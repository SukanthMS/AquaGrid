import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { extractAccessToken } from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const JWT_CLAIMS = {
  issuer: 'aquagrid-api',
  audience: 'aquagrid-client',
};

const signAccessToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      organizationId: user.organizationId ? user.organizationId.toString() : null,
    },
    env.JWT_ACCESS_SECRET,
    { ...JWT_CLAIMS, expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );

const signRefreshToken = (user) =>
  jwt.sign(
    {
      sub: user._id.toString(),
      type: 'refresh',
      jti: crypto.randomUUID(),
    },
    env.JWT_REFRESH_SECRET,
    { ...JWT_CLAIMS, expiresIn: env.JWT_REFRESH_EXPIRES_IN }
  );

const baseCookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax',
  path: '/',
});

const cookieOptions = (maxAgeMs) => ({
  ...baseCookieOptions(),
  maxAge: maxAgeMs,
});

const setAuthCookies = (res, accessToken, refreshToken) => {
  res.cookie('aquagrid_access_token', accessToken, cookieOptions(env.JWT_ACCESS_TTL_MS));
  res.cookie('aquagrid_refresh_token', refreshToken, cookieOptions(env.JWT_REFRESH_TTL_MS));
};

const clearAuthCookies = (res) => {
  res.clearCookie('aquagrid_access_token', baseCookieOptions());
  res.clearCookie('aquagrid_refresh_token', baseCookieOptions());
};

const populateSafeUser = async (userId) => {
  const user = await User.findById(userId)
    .populate('organizationId', 'name code type status city state location settings')
    .populate({
      path: 'householdId',
      select: 'householdNumber floor occupantsCount connectionType status buildingId',
      populate: { path: 'buildingId', select: 'name code' },
    });
  return user ? user.toSafeJSON() : null;
};

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, organizationCode } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const org = await Organization.findOne({ code: organizationCode, status: 'ACTIVE' });
  if (!org) {
    throw new ApiError(404, 'Active organization not found for the provided code');
  }

  const user = await User.create({
    name,
    email,
    passwordHash: password,
    phone,
    role: ROLES.RESIDENT,
    organizationId: org._id,
    householdId: null,
    assignmentStatus: 'UNASSIGNED',
    status: 'ACTIVE',
  });

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  user.refreshTokenHash = sha256(refreshToken);
  user.lastLoginAt = new Date();
  await user.save();

  setAuthCookies(res, accessToken, refreshToken);

  await recordAudit({
    req,
    user,
    organizationId: org._id,
    action: 'USER_REGISTER',
    entityType: 'User',
    entityId: user._id,
    summary: `Resident registered via organization code ${org.code} (UNASSIGNED)`,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Registration successful. Your account is pending household assignment.',
    data: {
      user: await populateSafeUser(user._id),
      accessToken,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const email = req.body.email.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
  const { password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash +refreshTokenHash');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const valid = await user.comparePassword(password);
  if (!valid) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (user.status !== 'ACTIVE') {
    throw new ApiError(403, `Account is ${user.status.toLowerCase()}. Please contact your administrator.`);
  }

  if (user.role !== ROLES.SUPER_ADMIN) {
    const org = await Organization.findById(user.organizationId).select('status name');
    if (!org || org.status !== 'ACTIVE') {
      throw new ApiError(403, 'Your organization account is currently inactive or suspended');
    }
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  user.refreshTokenHash = sha256(refreshToken);
  user.lastLoginAt = new Date();
  await user.save();

  setAuthCookies(res, accessToken, refreshToken);

  await recordAudit({
    req,
    user,
    organizationId: user.organizationId,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user._id,
    summary: `User ${user.email} signed in`,
  });

  return sendSuccess(res, {
    message: 'Login successful',
    data: {
      user: await populateSafeUser(user._id),
      accessToken,
    },
  });
});

export const refreshSession = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.aquagrid_refresh_token || req.body?.refreshToken;
  if (!incomingToken || typeof incomingToken !== 'string') {
    throw new ApiError(401, 'Refresh token required');
  }

  let decoded;
  try {
    decoded = jwt.verify(incomingToken, env.JWT_REFRESH_SECRET, {
      algorithms: ['HS256'],
      ...JWT_CLAIMS,
    });
    if (decoded.type !== 'refresh' || !decoded.sub) {
      throw new Error('Invalid refresh claim');
    }
  } catch {
    clearAuthCookies(res);
    throw new ApiError(401, 'Invalid or expired refresh token');
  }

  const incomingHash = sha256(incomingToken);
  const userLookup = await User.findById(decoded.sub).select('+refreshTokenHash');
  if (!userLookup) {
    clearAuthCookies(res);
    throw new ApiError(401, 'Refresh session is no longer valid');
  }

  if (userLookup.status !== 'ACTIVE') {
    await User.findByIdAndUpdate(userLookup._id, { refreshTokenHash: null });
    clearAuthCookies(res);
    throw new ApiError(403, `Account is ${userLookup.status.toLowerCase()}`);
  }

  if (userLookup.role !== ROLES.SUPER_ADMIN) {
    const org = await Organization.findById(userLookup.organizationId).select('status');
    if (!org || org.status !== 'ACTIVE') {
      await User.findByIdAndUpdate(userLookup._id, { refreshTokenHash: null });
      clearAuthCookies(res);
      throw new ApiError(403, 'Organization is suspended or inactive');
    }
  }

  const accessToken = signAccessToken(userLookup);
  const nextRefreshToken = signRefreshToken(userLookup);

  // Atomic compare-and-swap on refreshTokenHash prevents concurrent rotation races
  const rotatedUser = await User.findOneAndUpdate(
    {
      _id: userLookup._id,
      status: 'ACTIVE',
      refreshTokenHash: incomingHash,
    },
    { $set: { refreshTokenHash: sha256(nextRefreshToken) } },
    { new: true }
  );

  // If incoming hash did not match (token already rotated or revoked), treat as reuse and revoke session
  if (!rotatedUser) {
    await User.findByIdAndUpdate(userLookup._id, { refreshTokenHash: null });
    clearAuthCookies(res);
    throw new ApiError(401, 'Refresh token reuse detected or session invalidated');
  }

  setAuthCookies(res, accessToken, nextRefreshToken);

  return sendSuccess(res, {
    message: 'Session refreshed',
    data: {
      user: await populateSafeUser(rotatedUser._id),
      accessToken,
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  let actor = req.user || null;

  if (!actor) {
    const refreshToken = req.cookies?.aquagrid_refresh_token || req.body?.refreshToken;
    if (typeof refreshToken === 'string' && refreshToken) {
      try {
        const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET, {
          algorithms: ['HS256'],
          ...JWT_CLAIMS,
        });
        actor = await User.findById(decoded.sub);
      } catch {
        // Ignore expired/invalid refresh token; try Bearer/access token next
      }
    }
  }

  if (!actor) {
    const accessToken = extractAccessToken(req);
    if (accessToken) {
      try {
        const decoded = jwt.verify(accessToken, env.JWT_ACCESS_SECRET, {
          algorithms: ['HS256'],
          ...JWT_CLAIMS,
          ignoreExpiration: true,
        });
        if (decoded?.sub) {
          actor = await User.findById(decoded.sub);
        }
      } catch {
        // Ignore malformed access token; cookies are cleared unconditionally
      }
    }
  }

  if (actor) {
    await User.findByIdAndUpdate(actor._id, { refreshTokenHash: null });
    await recordAudit({
      req,
      user: actor,
      organizationId: actor.organizationId,
      action: 'USER_LOGOUT',
      entityType: 'User',
      entityId: actor._id,
      summary: `User ${actor.email} signed out`,
    });
  }
  clearAuthCookies(res);
  return sendSuccess(res, { message: 'Logged out successfully' });
});

export const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Authenticated profile retrieved',
    data: { user: await populateSafeUser(req.user._id) },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone } = req.body;
  const update = {};
  if (name !== undefined) update.name = name;
  if (phone !== undefined) update.phone = phone;

  const user = await User.findByIdAndUpdate(req.user._id, update, {
    new: true,
    runValidators: true,
  }).populate('organizationId', 'name code type status city state location settings');

  await recordAudit({
    req,
    user: req.user,
    organizationId: req.user.organizationId,
    action: 'PROFILE_UPDATE',
    entityType: 'User',
    entityId: req.user._id,
    summary: 'Updated profile details',
  });

  return sendSuccess(res, {
    message: 'Profile updated successfully',
    data: { user: await populateSafeUser(user._id) },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');

  const isValid = await user.comparePassword(currentPassword);
  if (!isValid) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.passwordHash = newPassword;
  const nextRefreshToken = signRefreshToken(user);
  user.refreshTokenHash = sha256(nextRefreshToken);
  await user.save();

  const accessToken = signAccessToken(user);
  setAuthCookies(res, accessToken, nextRefreshToken);

  await recordAudit({
    req,
    user: req.user,
    organizationId: req.user.organizationId,
    action: 'PASSWORD_CHANGE',
    entityType: 'User',
    entityId: req.user._id,
    summary: 'Changed account password',
  });

  return sendSuccess(res, {
    message: 'Password updated successfully',
    data: { accessToken },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const emailConfigured = Boolean(env.SMTP_HOST && env.SMTP_FROM);
  const user = await User.findOne({ email });

  if (user && user.status === 'ACTIVE') {
    const rawToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetToken = sha256(rawToken);
    user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    if (env.NODE_ENV === 'development') {
      console.info(`[AquaGrid Dev Password Reset] Email: ${email} | Token: ${rawToken}`);
    }

    await recordAudit({
      req,
      user,
      organizationId: user.organizationId,
      action: 'PASSWORD_RESET_REQUEST',
      entityType: 'User',
      entityId: user._id,
      summary: `Password reset requested for ${email}`,
    });
  }

  return sendSuccess(res, {
    message: emailConfigured
      ? 'If an active account matches that email, a password reset instruction has been sent.'
      : 'If an active account matches that email, a reset token was generated. Email delivery (SMTP) is not configured on this server; contact your administrator or check server logs in development.',
    data: { emailConfigured },
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const hashedToken = sha256(token);

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetToken +passwordResetExpires');

  if (!user) {
    throw new ApiError(400, 'Invalid or expired password reset token');
  }

  user.passwordHash = password;
  user.passwordResetToken = null;
  user.passwordResetExpires = null;
  user.refreshTokenHash = null;
  await user.save();
  clearAuthCookies(res);

  await recordAudit({
    req,
    user,
    organizationId: user.organizationId,
    action: 'PASSWORD_RESET_COMPLETE',
    entityType: 'User',
    entityId: user._id,
    summary: `Password reset completed for ${user.email}`,
  });

  return sendSuccess(res, {
    message: 'Password has been reset successfully. You may now log in.',
  });
});
