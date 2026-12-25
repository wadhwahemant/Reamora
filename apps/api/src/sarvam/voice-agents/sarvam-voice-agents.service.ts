import { Injectable } from '@nestjs/common';
import { SarvamHttpService } from '../sarvam-http.service.js';

export interface VoiceAgentAppSummary {
  id?: string;
  name?: string;
  status?: string;
  [key: string]: unknown;
}

@Injectable()
export class SarvamVoiceAgentsService {
  constructor(private readonly sarvamHttp: SarvamHttpService) {}

  getConfigurationStatus(): {
    configured: boolean;
    baseUrl: string;
    capabilities: string[];
  } {
    return {
      configured: this.sarvamHttp.isVoiceAgentConfigured(),
      baseUrl: this.sarvamHttp.getVoiceAgentBaseUrl(),
      capabilities: ['app-authoring', 'sarvam-kb', 'scheduling', 'outbounds', 'analytics', 'evals'],
    };
  }

  async listApps(): Promise<VoiceAgentAppSummary[]> {
    const data = await this.sarvamHttp.requestVoiceAgent<
      VoiceAgentAppSummary[] | { items?: VoiceAgentAppSummary[]; data?: VoiceAgentAppSummary[] }
    >('GET', '/app-authoring/apps');
    if (Array.isArray(data)) {
      return data;
    }
    return data.items ?? data.data ?? [];
  }

  async createKnowledgeDocument(payload: {
    knowledgeBaseId: string;
    title: string;
    content: string;
    metadata?: Record<string, unknown>;
  }): Promise<Record<string, unknown>> {
    return this.sarvamHttp.requestVoiceAgent<Record<string, unknown>>(
      'POST',
      `/sarvam-kb/knowledge-bases/${encodeURIComponent(payload.knowledgeBaseId)}/documents`,
      {
        title: payload.title,
        content: payload.content,
        ...(payload.metadata ? { metadata: payload.metadata } : {}),
      },
    );
  }
}
