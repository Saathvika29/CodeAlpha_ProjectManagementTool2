import api from './api';

export const taskService = {
  async list(params = {}) {
    const { data } = await api.get('/tasks', { params });
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/tasks', payload);
    return data;
  },
  async getDetails(taskId) {
    const { data } = await api.get(`/tasks/${taskId}`);
    return data;
  },
  async update(taskId, payload) {
    const { data } = await api.put(`/tasks/${taskId}`, payload);
    return data;
  },
  async moveKanban(taskId, payload) {
    const { data } = await api.patch(`/tasks/${taskId}/move`, payload);
    return data;
  },
  async remove(taskId) {
    const { data } = await api.delete(`/tasks/${taskId}`);
    return data;
  },
  async addSubtask(taskId, payload) {
    const { data } = await api.post(`/tasks/${taskId}/subtasks`, payload);
    return data;
  },
  async updateSubtask(taskId, subtaskId, payload) {
    const { data } = await api.patch(`/tasks/${taskId}/subtasks/${subtaskId}`, payload);
    return data;
  },
  async deleteSubtask(taskId, subtaskId) {
    const { data } = await api.delete(`/tasks/${taskId}/subtasks/${subtaskId}`);
    return data;
  },
  async addChecklistItem(taskId, text) {
    const { data } = await api.post(`/tasks/${taskId}/checklist`, { text });
    return data;
  },
  async updateChecklistItem(taskId, itemId, payload) {
    const { data } = await api.patch(`/tasks/${taskId}/checklist/${itemId}`, payload);
    return data;
  },
  async deleteChecklistItem(taskId, itemId) {
    const { data } = await api.delete(`/tasks/${taskId}/checklist/${itemId}`);
    return data;
  },
  async uploadAttachment(taskId, file) {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post(`/tasks/${taskId}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async deleteAttachment(taskId, attachmentId) {
    const { data } = await api.delete(`/tasks/${taskId}/attachments/${attachmentId}`);
    return data;
  },
  async getDashboardStats() {
    const { data } = await api.get('/tasks/dashboard/stats');
    return data;
  },
  async getCalendarData(params = {}) {
    const { data } = await api.get('/tasks/calendar', { params });
    return data;
  },
};
