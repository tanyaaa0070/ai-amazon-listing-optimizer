import axios from 'axios';

function resolveApiBaseUrl() {
  const viteUrl = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_API_BASE_URL : undefined;
  const viteReactAppUrl =
    typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.REACT_APP_API_BASE_URL : undefined;
  const nodeReactAppUrl =
    typeof process !== 'undefined' && process.env ? process.env.REACT_APP_API_BASE_URL : undefined;

  const rawUrl = viteUrl || viteReactAppUrl || nodeReactAppUrl || 'http://localhost:5000';
  return rawUrl.replace(/\/+$/, '');
}

const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
  },
});

function extractErrorMessage(err) {
  if (err.response?.data?.error) {
    return err.response.data.error;
  }
  if (err.code === 'ECONNABORTED') {
    return 'Request timed out. The Amazon page or AI optimization took too long to respond.';
  }
  if (err.message === 'Network Error') {
    return 'Unable to reach the backend API. Verify the server is running and CORS/API URL settings are correct.';
  }
  return err.message || 'An unexpected error occurred.';
}

export async function checkHealth() {
  try {
    const { data } = await apiClient.get('/api/health', { timeout: 5000 });
    return data;
  } catch (err) {
    throw new Error(extractErrorMessage(err));
  }
}

export async function optimizeListing(asin, domain = 'com') {
  try {
    const { data } = await apiClient.post('/api/optimize', { asin, domain });
    return data;
  } catch (err) {
    throw new Error(extractErrorMessage(err));
  }
}

export async function fetchAsinHistory(asin) {
  try {
    const { data } = await apiClient.get(`/api/history/${encodeURIComponent(asin)}`);
    return data;
  } catch (err) {
    throw new Error(extractErrorMessage(err));
  }
}

export default apiClient;
