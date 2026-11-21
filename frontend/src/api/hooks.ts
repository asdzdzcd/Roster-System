import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import type { Alternatives, Assignment, Brand, CellEditPreview, Dashboard, Employee, GenerateResult, Holiday, LeaveImpact, Pod, Process, Requirement, RosterPayload, Issue, Preview } from "./types";

export const useMeta = () => useQuery({ queryKey: ["meta"], queryFn: () => api<{ default_month: string; solver_time_limit_s: number }>("/meta") });
export const useDashboard = (month: string) => useQuery({ queryKey: ["dashboard", month], queryFn: () => api<Dashboard>("/dashboard", { params: { month } }) });
export const useRoster = (month: string) => useQuery({ queryKey: ["roster", month], queryFn: () => api<RosterPayload>(`/rosters/${month}`) });
export const useConflicts = (rid: number | null | undefined) =>
  useQuery({ queryKey: ["conflicts", rid], enabled: !!rid, queryFn: () => api<Issue[]>(`/rosters/${rid}/conflicts`) });
export const useAlternatives = (key: string | null, rid: number | null | undefined) =>
  useQuery({ queryKey: ["alternatives", key, rid], enabled: !!key && !!rid,
    queryFn: () => api<Alternatives>(`/conflicts/${encodeURIComponent(key!)}/alternatives`, { params: { roster_id: rid! } }) });

export function useConfigList<T>(path: string) {
  return useQuery({ queryKey: ["config", path], queryFn: () => api<T[]>(`/${path}`) });
}
export const useEmployees = () => useConfigList<Employee>("employees");
export const useBrands = () => useConfigList<Brand>("brands");
export const usePods = () => useConfigList<Pod>("pods");
export const useProcesses = () => useConfigList<Process>("processes");
export const useAssignments = () => useConfigList<Assignment>("assignments");
export const useRequirements = () => useConfigList<Requirement>("coverage-requirements");
export const useHolidays = () => useConfigList<Holiday>("holidays");

/** Every mutation can change coverage anywhere, so refresh everything. Cheap at this scale. */
export function useApiMutation<I, O>(fn: (input: I) => Promise<O>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries() });
}
export const useGenerate = () => useApiMutation((month: string) => api<GenerateResult>("/rosters/generate", { method: "POST", body: { month } }));
export const useAddLeave = () => useApiMutation((b: { employee_id: number; date: string; type: string }) =>
  api<{ leave: { id: number }; impact: LeaveImpact }>("/leaves", { method: "POST", body: b }));
export const useValidate = () => useApiMutation((rid: number) => api<{ ok: boolean; status: string; message: string }>(`/rosters/${rid}/validate`, { method: "POST" }));
export const usePublish = () => useApiMutation((rid: number) => api<{ status: string }>(`/rosters/${rid}/publish`, { method: "POST" }));
export const useReset = () => useApiMutation(() => api("/demo/reset", { method: "POST" }));
export type ResolveBody = { action: "REASSIGN" | "SWAP" | "KEEP"; employee_id?: number; off_on?: string; roster_id: number; preview?: boolean };
export const useResolve = (key: string) => useApiMutation((b: ResolveBody) =>
  api<Preview & { applied: boolean; message?: string; kept?: boolean }>(`/conflicts/${encodeURIComponent(key)}/resolve`, { method: "POST", body: b }));
export type CellEdit = { employee_id: number; date: string; status: string; brand_id?: number | null; confirm?: boolean };
export const useCellEdit = (rid: number) => useApiMutation((b: CellEdit & { preview?: boolean }) =>
  api<CellEditPreview>(`/rosters/${rid}/cells`, { method: "PATCH", params: b.preview ? { preview: true } : undefined, body: { ...b, preview: undefined } }));
