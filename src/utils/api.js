import axios from 'axios';

const BASE_URL = process.env.REACT_APP_API_URL || '';
const api = axios.create({ baseURL: `${BASE_URL}/api` });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('sp_token');
  if (token) config.headers['Authorization'] = `Bearer ${token}`;
  return config;
});

// Auth
export const authLogin    = (u,p)  => api.post('/auth/login',    {username:u,password:p});
export const authRegister = (d)    => api.post('/auth/register', d);
export const authMe       = ()     => api.get('/auth/me');
export const authUsers    = ()     => api.get('/auth/users');

// Profiles
export const getProfiles   = (p)   => api.get('/profiles', {params:p});
export const getProfile    = (id)  => api.get(`/profiles/${id}`);
export const updateProfile = (id,d)=> api.put(`/profiles/${id}`, d);
export const patchStatus   = (id,s)=> api.patch(`/profiles/${id}/status`, {status:s});
export const deleteProfile = (id)  => api.delete(`/profiles/${id}`);
export const getUsernames  = ()    => api.get('/profiles/usernames');
export const uploadPhoto   = (id,fd,onP) => api.post(`/profiles/${id}/photo`, fd, {
  headers:{'Content-Type':'multipart/form-data'},
  onUploadProgress: e => onP?.(Math.round(e.loaded*100/e.total)),
});
export const uploadExcel   = (file,onP) => {
  const fd=new FormData(); fd.append('excelFile',file);
  return api.post('/profiles/excel/upload', fd, {
    headers:{'Content-Type':'multipart/form-data'},
    onUploadProgress: e => onP?.(Math.round(e.loaded*100/e.total)),
  });
};
export const exportExcel   = (fields, profileIds) =>
  api.post('/profiles/export-excel', {fields,profileIds}, {responseType:'blob'});

// Admin
export const getAdminStats   = ()  => api.get('/admin/stats');
export const downloadUserZip = (u) => api.get(`/admin/download/${u}`, {responseType:'blob'});

export default api;

// Bulk photo upload
export const bulkUploadPhotos = (files, onP) => {
  const fd = new FormData();
  files.forEach(f => fd.append('photos', f));
  return api.post('/profiles/bulk-photos', fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: e => onP?.(Math.round(e.loaded * 100 / e.total)),
  });
};
