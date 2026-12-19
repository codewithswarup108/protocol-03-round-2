import { apiRequest } from './api';

export async function listAssessments(projectId) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/assessments`);
}

export async function createPendingAssessment(projectId, robotId, resultData = {}) {
  return apiRequest(`/api/projects/${encodeURIComponent(projectId)}/assessments`, {
    method: 'POST',
    body: JSON.stringify({
      robot_id: robotId,
      result_data: resultData,
    }),
  });
}
