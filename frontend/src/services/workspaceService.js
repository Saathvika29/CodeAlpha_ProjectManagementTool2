import api from './api';

export const workspaceService = {
  async list() {
    const { data } = await api.get('/workspaces');
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/workspaces', payload);
    return data;
  },
  async switchWorkspace(workspaceId) {
    const { data } = await api.post(`/workspaces/${workspaceId}/switch`);
    return data;
  },
  async getDetails(workspaceId) {
    const { data } = await api.get(`/workspaces/${workspaceId}`);
    return data;
  },
  async update(workspaceId, payload) {
    const { data } = await api.put(`/workspaces/${workspaceId}`, payload);
    return data;
  },
  async inviteMember(workspaceId, payload) {
    const { data } = await api.post(`/workspaces/${workspaceId}/invitations`, payload);
    return data;
  },
  async acceptInvitation(token) {
    const { data } = await api.post('/workspaces/invitations/accept', { token });
    return data;
  },
  async revokeInvitation(workspaceId, invitationId) {
    const { data } = await api.delete(
      `/workspaces/${workspaceId}/invitations/${invitationId}`
    );
    return data;
  },
  async updateMemberRole(workspaceId, userId, role) {
    const { data } = await api.put(`/workspaces/${workspaceId}/members/${userId}`, {
      role,
    });
    return data;
  },
  async removeMember(workspaceId, userId) {
    const { data } = await api.delete(`/workspaces/${workspaceId}/members/${userId}`);
    return data;
  },
  async search(workspaceId, q) {
    const { data } = await api.get(`/workspaces/${workspaceId}/search`, {
      params: { q },
    });
    return data;
  },
};
