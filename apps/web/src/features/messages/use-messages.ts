import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddOptOutRequest,
  CreateBulkMessageRequest,
  MessageChannel,
  PreviewBulkRequest,
  SendDocumentRequest,
  SendThreadMessageRequest,
  StartThreadRequest,
  ThreadStatus,
  UpdateMessagingSettingsRequest,
  UpdateThreadRequest,
  UpsertMessageTemplateRequest,
  UpsertQuickReplyRequest,
} from '@erp/contracts';
import {
  addOptOut,
  createBulk,
  createQuickReply,
  createTemplate,
  deleteQuickReply,
  deleteTemplate,
  getCampaign,
  getMessagingSettings,
  getMessagingStatus,
  getThread,
  listCampaigns,
  listOptOuts,
  listQuickReplies,
  listTemplates,
  listThreads,
  loadPresetQuickReplies,
  loadPresetTemplates,
  previewBulk,
  removeOptOut,
  retryCampaign,
  sendCampaign,
  sendDocument,
  sendDueReminders,
  sendThreadMedia,
  sendThreadMessage,
  startThread,
  submitTemplateToMeta,
  syncTemplatesFromMeta,
  testWhatsAppConnection,
  updateMessagingSettings,
  updateQuickReply,
  updateTemplate,
  updateThread,
  uploadTemplateMedia,
} from './messages-api';

const KEY = 'messages';

export const useMessagingStatus = (enabled = true) =>
  useQuery({ queryKey: [KEY, 'status'], queryFn: getMessagingStatus, enabled, staleTime: 60_000 });

export const useCampaigns = (params: {
  page: number;
  pageSize: number;
  kind?: 'BULK' | 'INVOICE' | 'RECEIPT';
  channel?: MessageChannel;
  q?: string;
}) =>
  useQuery({
    queryKey: [KEY, 'campaigns', params],
    queryFn: () => listCampaigns(params),
    placeholderData: keepPreviousData,
  });

export const useOptOuts = (enabled = true) =>
  useQuery({ queryKey: [KEY, 'opt-outs'], queryFn: listOptOuts, enabled });

export const useCampaign = (id: string | null) =>
  useQuery({
    queryKey: [KEY, 'campaign', id],
    queryFn: () => getCampaign(id as string),
    enabled: id !== null,
  });

export const useThreads = (
  params: { page: number; pageSize: number; status?: ThreadStatus; unreadOnly?: boolean; q?: string },
  enabled = true,
) =>
  useQuery({
    queryKey: [KEY, 'threads', params],
    queryFn: () => listThreads(params),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: enabled ? 8_000 : false,
  });

export const useThread = (id: string | null) =>
  useQuery({
    queryKey: [KEY, 'thread', id],
    queryFn: () => getThread(id as string),
    enabled: id !== null,
    refetchInterval: id !== null ? 8_000 : false,
  });

export const useTemplates = (enabled = true) =>
  useQuery({
    queryKey: [KEY, 'templates'],
    queryFn: listTemplates,
    enabled,
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some((t) => t.status === 'PENDING') ? 20_000 : false;
    },
  });

export const useQuickReplies = (enabled = true) =>
  useQuery({ queryKey: [KEY, 'quick-replies'], queryFn: listQuickReplies, enabled });

export const useMessagingSettings = (enabled = true) =>
  useQuery({ queryKey: [KEY, 'settings'], queryFn: getMessagingSettings, enabled });

export function useMessageMutations() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: [KEY] });
  return {
    preview: useMutation({ mutationFn: (values: PreviewBulkRequest) => previewBulk(values) }),
    create: useMutation({
      mutationFn: (values: CreateBulkMessageRequest) => createBulk(values),
      onSuccess: refresh,
    }),
    send: useMutation({ mutationFn: (id: string) => sendCampaign(id), onSuccess: refresh }),
    retry: useMutation({ mutationFn: (id: string) => retryCampaign(id), onSuccess: refresh }),
    addOptOut: useMutation({
      mutationFn: (values: AddOptOutRequest) => addOptOut(values),
      onSuccess: refresh,
    }),
    removeOptOut: useMutation({
      mutationFn: (customerId: string) => removeOptOut(customerId),
      onSuccess: refresh,
    }),
    document: useMutation({
      mutationFn: (values: SendDocumentRequest) => sendDocument(values),
      onSuccess: refresh,
    }),
    startThread: useMutation({
      mutationFn: (values: StartThreadRequest) => startThread(values),
      onSuccess: refresh,
    }),
    updateThread: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateThreadRequest }) =>
        updateThread(id, values),
      onSuccess: refresh,
    }),
    sendThreadMessage: useMutation({
      mutationFn: ({ id, values }: { id: string; values: SendThreadMessageRequest }) =>
        sendThreadMessage(id, values),
      onSuccess: refresh,
    }),
    sendThreadMedia: useMutation({
      mutationFn: ({ id, file, caption }: { id: string; file: File; caption?: string }) =>
        sendThreadMedia(id, file, caption),
      onSuccess: refresh,
    }),
    uploadTemplateMedia: useMutation({
      mutationFn: (file: File) => uploadTemplateMedia(file),
    }),
    createTemplate: useMutation({
      mutationFn: (values: UpsertMessageTemplateRequest) => createTemplate(values),
      onSuccess: refresh,
    }),
    updateTemplate: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpsertMessageTemplateRequest }) =>
        updateTemplate(id, values),
      onSuccess: refresh,
    }),
    deleteTemplate: useMutation({
      mutationFn: (id: string) => deleteTemplate(id),
      onSuccess: refresh,
    }),
    loadPresetTemplates: useMutation({
      mutationFn: () => loadPresetTemplates(),
      onSuccess: refresh,
    }),
    syncTemplates: useMutation({
      mutationFn: () => syncTemplatesFromMeta(),
      onSuccess: refresh,
    }),
    submitTemplate: useMutation({
      mutationFn: (id: string) => submitTemplateToMeta(id),
      onSuccess: refresh,
    }),
    sendDueReminders: useMutation({
      mutationFn: (branchId?: string) => sendDueReminders(branchId),
      onSuccess: refresh,
    }),
    createQuickReply: useMutation({
      mutationFn: (values: UpsertQuickReplyRequest) => createQuickReply(values),
      onSuccess: refresh,
    }),
    updateQuickReply: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpsertQuickReplyRequest }) =>
        updateQuickReply(id, values),
      onSuccess: refresh,
    }),
    deleteQuickReply: useMutation({
      mutationFn: (id: string) => deleteQuickReply(id),
      onSuccess: refresh,
    }),
    loadPresetQuickReplies: useMutation({
      mutationFn: () => loadPresetQuickReplies(),
      onSuccess: refresh,
    }),
    updateSettings: useMutation({
      mutationFn: (values: UpdateMessagingSettingsRequest) => updateMessagingSettings(values),
      onSuccess: refresh,
    }),
    testConnection: useMutation({
      mutationFn: () => testWhatsAppConnection(),
    }),
  };
}
