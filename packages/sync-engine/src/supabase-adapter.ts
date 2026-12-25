import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { TrackerSnapshotData } from "@tracker/domain";
import type {
  PushSnapshotResponse,
  RemoteSnapshotRecord,
  SyncDevice,
  SyncTransport,
} from "./index.js";

export interface SupabaseSyncConfig {
  url: string;
  anonKey: string;
}

export function createTrackerSupabaseClient(config: SupabaseSyncConfig): SupabaseClient {
  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export class SupabaseSyncTransport implements SyncTransport {
  constructor(private readonly client: SupabaseClient) {}

  async pullSnapshot(): Promise<RemoteSnapshotRecord | null> {
    const { data, error } = await this.client
      .from("tracker_snapshots")
      .select("revision, checksum_sha256, payload, updated_by_device, updated_at")
      .maybeSingle();

    if (error) {
      throw new Error(`Supabase pull failed: ${error.message}`);
    }
    if (!data) return null;
    return {
      revision: Number(data.revision),
      checksumSha256: String(data.checksum_sha256),
      payload: data.payload as TrackerSnapshotData,
      updatedByDevice: String(data.updated_by_device),
      updatedAt: String(data.updated_at),
    };
  }

  async pushSnapshot(input: {
    expectedRevision: number;
    checksumSha256: string;
    payload: TrackerSnapshotData;
    deviceId: string;
    deviceName: string;
  }): Promise<PushSnapshotResponse> {
    const { data, error } = await this.client.rpc("push_tracker_snapshot", {
      p_expected_revision: input.expectedRevision,
      p_checksum: input.checksumSha256,
      p_payload: input.payload,
      p_device_id: input.deviceId,
      p_device_name: input.deviceName,
      p_schema_version: 1,
    });

    if (error) {
      throw new Error(`Supabase push failed: ${error.message}`);
    }

    const row = data as Record<string, unknown>;
    return {
      ok: Boolean(row.ok),
      reason: row.reason as PushSnapshotResponse["reason"],
      revision: row.revision !== undefined ? Number(row.revision) : undefined,
      updatedAt: row.updated_at ? String(row.updated_at) : undefined,
      serverRevision: row.server_revision !== undefined ? Number(row.server_revision) : undefined,
      serverChecksum: row.server_checksum ? String(row.server_checksum) : undefined,
      serverPayload: row.server_payload as TrackerSnapshotData | undefined,
      serverUpdatedAt: row.server_updated_at ? String(row.server_updated_at) : undefined,
      serverUpdatedByDevice: row.server_updated_by_device
        ? String(row.server_updated_by_device)
        : undefined,
    };
  }

  async listDevices(): Promise<SyncDevice[]> {
    const { data, error } = await this.client
      .from("tracker_devices")
      .select("device_id, device_name, last_seen_at, revoked_at")
      .order("last_seen_at", { ascending: false });

    if (error) {
      throw new Error(`Failed to list devices: ${error.message}`);
    }
    return (data ?? []).map((row) => ({
      deviceId: String(row.device_id),
      deviceName: String(row.device_name),
      lastSeenAt: String(row.last_seen_at),
      revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    }));
  }

  async revokeDevice(deviceId: string): Promise<void> {
    const { error } = await this.client
      .from("tracker_devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("device_id", deviceId);
    if (error) {
      throw new Error(`Failed to revoke device: ${error.message}`);
    }
  }
}
