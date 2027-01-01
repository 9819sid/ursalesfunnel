/**
 * Database types for the Supabase client.
 * Hand-maintained to match supabase/migrations. Regenerate with:
 *   npx supabase gen types typescript --project-id <ref> --schema public > types/database.ts
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type PlatformRole = "platform_admin" | "staff";
export type TenantRoleEnum = "owner" | "admin" | "manager" | "operator" | "viewer";
export type MembershipStatus = "active" | "disabled";
export type TenantStatus = "active" | "paused" | "archived";

export type Database = {
  public: {
    Tables: {
      tenants: {
        Row: {
          id: string;
          name: string;
          slug: string;
          website: string | null;
          timezone: string;
          status: TenantStatus;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: {
          name?: string;
          website?: string | null;
          timezone?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          platform_role: PlatformRole;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: {
          full_name?: string | null;
        };
        Relationships: [];
      };
      tenant_memberships: {
        Row: {
          id: string;
          tenant_id: string;
          user_id: string;
          role: TenantRoleEnum;
          status: MembershipStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          user_id: string;
          role: TenantRoleEnum;
          status?: MembershipStatus;
        };
        Update: {
          role?: TenantRoleEnum;
          status?: MembershipStatus;
        };
        Relationships: [
          {
            foreignKeyName: "tenant_memberships_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tenant_memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      invitations: {
        Row: {
          id: string;
          tenant_id: string;
          email: string;
          role: TenantRoleEnum;
          token_hash: string;
          invited_by: string | null;
          expires_at: string;
          accepted_at: string | null;
          accepted_by: string | null;
          revoked_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          email: string;
          role: TenantRoleEnum;
          token_hash: string;
          invited_by: string;
          expires_at?: string;
        };
        Update: {
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "invitations_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          tenant_id: string;
          actor_id: string | null;
          action: string;
          entity_type: string;
          entity_id: string | null;
          before_after_json: Json;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      create_tenant: {
        Args: { p_name: string; p_slug: string; p_timezone?: string; p_website?: string | null };
        Returns: string;
      };
      accept_invitation: {
        Args: { p_token: string };
        Returns: string;
      };
      is_platform_admin: { Args: Record<string, never>; Returns: boolean };
      is_tenant_member: { Args: { p_tenant_id: string }; Returns: boolean };
      has_tenant_role: {
        Args: { p_tenant_id: string; p_roles: TenantRoleEnum[] };
        Returns: boolean;
      };
    };
    Enums: {
      platform_role: PlatformRole;
      tenant_role: TenantRoleEnum;
      membership_status: MembershipStatus;
      tenant_status: TenantStatus;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
