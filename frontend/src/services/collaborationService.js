import api from './api';

export const collaborationService = {
  async listComments(taskId) {
    const { data } = await api.get(`/comments/task/${taskId}`);
    return data;
  },
  async addComment(taskId, content) {
    const { data } = await api.post(`/comments/task/${taskId}`, { content });
    return data;
  },
  async updateComment(commentId, content) {
    const { data } = await api.put(`/comments/${commentId}`, { content });
    return data;
  },
  async deleteComment(commentId) {
    const { data } = await api.delete(`/comments/${commentId}`);
    return data;
  },
  async listNotifications(params = {}) {
    const { data } = await api.get('/notifications', { params });
    return data;
  },
  async markNotificationRead(id) {
    const { data } = await api.patch(`/notifications/${id}/read`);
    return data;
  },
  async markAllNotificationsRead() {
    const { data } = await api.patch('/notifications/read-all');
    return data;
  },
  async deleteNotification(id) {
    const { data } = await api.delete(`/notifications/${id}`);
    return data;
  },
  async listActivities(params = {}) {
    const { data } = await api.get('/activities', { params });
    return data;
  },
  async getActiveTimer() {
    const { data } = await api.get('/time-entries/active');
    return data;
  },
  async getTimeSummary(params = {}) {
    const { data } = await api.get('/time-entries/summary', { params });
    return data;
  },
  async startTimer(taskId, description = '') {
    const { data } = await api.post('/time-entries/start', { taskId, description });
    return data;
  },
  async stopTimer(entryId, description) {
    const { data } = await api.post(`/time-entries/${entryId}/stop`, { description });
    return data;
  },
  async deleteTimeEntry(entryId) {
    const { data } = await api.delete(`/time-entries/${entryId}`);
    return data;
  },
};
