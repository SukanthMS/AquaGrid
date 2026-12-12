import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve();
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    const skipRefreshPaths = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/me'];
    const isSkipPath = skipRefreshPaths.some((p) => originalRequest?.url?.includes(p));

    if (error.response?.status === 401 && !originalRequest?._retry && !isSkipPath) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(() => api(originalRequest));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        await api.post('/auth/refresh');
        processQueue(null);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError);
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export const getApiErrorMessage = (err, fallback = 'Something went wrong') => {
  const details = err?.response?.data?.details;
  if (Array.isArray(details) && details.length > 0) {
    return `${err.response.data.message}: ${details.map((d) => d.message).join(', ')}`;
  }
  return err?.response?.data?.message || err?.message || fallback;
};
