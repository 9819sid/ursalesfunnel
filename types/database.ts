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

export type CampaignStatus = "draft" | "active" | "paused" | "completed" | "archived";
export type VerificationStatus = "unverified" | "verified" | "invalid" | "unknown";
export type EvidenceEntityType = "company" | "contact" | "lead";
export type LeadStatus =
  | "new"
  | "researching"
  | "review"
  | "approved"
  | "rejected"
  | "enrolled"
  | "disqualified";
export type ActivityType =
  | "research"
  | "score_change"
  | "review"
  | "approval"
  | "rejection"
  | "draft"
  | "email_sent"
  | "reply"
  | "task"
  | "call"
  | "note"
  | "import"
  | "status_change";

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
      icp_configs: {
        Row: {
          id: string;
          tenant_id: string;
          config_key: string;
          name: string;
          version: number;
          criteria_json: Json;
          exclusions_json: Json;
          weights_json: Json;
          custom_questions_json: Json;
          notes: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          config_key: string;
          name: string;
          version: number;
          criteria_json?: Json;
          exclusions_json?: Json;
          weights_json?: Json;
          custom_questions_json?: Json;
          notes?: string | null;
          created_by?: string | null;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "icp_configs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      campaigns: {
        Row: {
          id: string;
          tenant_id: string;
          name: string;
          icp_config_id: string | null;
          status: CampaignStatus;
          owner_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          name: string;
          icp_config_id?: string | null;
          status?: CampaignStatus;
          owner_id?: string | null;
        };
        Update: {
          name?: string;
          icp_config_id?: string | null;
          status?: CampaignStatus;
          owner_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "campaigns_tenant_id_icp_config_id_fkey";
            columns: ["tenant_id", "icp_config_id"];
            isOneToOne: false;
            referencedRelation: "icp_configs";
            referencedColumns: ["tenant_id", "id"];
          },
          {
            foreignKeyName: "campaigns_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      companies: {
        Row: {
          id: string;
          tenant_id: string;
          normalized_domain: string;
          name: string;
          website: string | null;
          location_json: Json;
          industry: string | null;
          size_band: string | null;
          employee_count: number | null;
          summary: string | null;
          profile_json: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          normalized_domain: string;
          name: string;
          website?: string | null;
          location_json?: Json;
          industry?: string | null;
          size_band?: string | null;
          employee_count?: number | null;
          summary?: string | null;
          profile_json?: Json;
          created_by?: string | null;
        };
        Update: {
          normalized_domain?: string;
          name?: string;
          website?: string | null;
          location_json?: Json;
          industry?: string | null;
          size_band?: string | null;
          employee_count?: number | null;
          summary?: string | null;
          profile_json?: Json;
        };
        Relationships: [];
      };
      contacts: {
        Row: {
          id: string;
          tenant_id: string;
          company_id: string;
          full_name: string;
          title: string | null;
          email: string | null;
          email_normalized: string | null;
          phone: string | null;
          linkedin_url: string | null;
          verification_status: VerificationStatus;
          source: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          company_id: string;
          full_name: string;
          title?: string | null;
          email?: string | null;
          phone?: string | null;
          linkedin_url?: string | null;
          verification_status?: VerificationStatus;
          source?: string | null;
        };
        Update: {
          company_id?: string;
          full_name?: string;
          title?: string | null;
          email?: string | null;
          phone?: string | null;
          linkedin_url?: string | null;
          verification_status?: VerificationStatus;
          source?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contacts_tenant_id_company_id_fkey";
            columns: ["tenant_id", "company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["tenant_id", "id"];
          },
        ];
      };
      evidence: {
        Row: {
          id: string;
          tenant_id: string;
          entity_type: EvidenceEntityType;
          entity_id: string;
          claim: string;
          source_url: string;
          source_name: string;
          observed_at: string | null;
          retrieved_at: string;
          confidence: number;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          entity_type: EvidenceEntityType;
          entity_id: string;
          claim: string;
          source_url: string;
          source_name: string;
          observed_at?: string | null;
          retrieved_at?: string;
          confidence: number;
          created_by?: string | null;
        };
        Update: never;
        Relationships: [];
      };
      leads: {
        Row: {
          id: string;
          tenant_id: string;
          company_id: string;
          primary_contact_id: string | null;
          campaign_id: string | null;
          score: number | null;
          score_breakdown_json: Json;
          status: LeadStatus;
          owner_id: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          company_id: string;
          primary_contact_id?: string | null;
          campaign_id?: string | null;
          score?: number | null;
          score_breakdown_json?: Json;
          status?: LeadStatus;
          owner_id?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_reason?: string | null;
        };
        Update: {
          primary_contact_id?: string | null;
          campaign_id?: string | null;
          score?: number | null;
          score_breakdown_json?: Json;
          status?: LeadStatus;
          owner_id?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "leads_tenant_id_company_id_fkey";
            columns: ["tenant_id", "company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["tenant_id", "id"];
          },
          {
            foreignKeyName: "leads_tenant_id_primary_contact_id_fkey";
            columns: ["tenant_id", "primary_contact_id"];
            isOneToOne: false;
            referencedRelation: "contacts";
            referencedColumns: ["tenant_id", "id"];
          },
          {
            foreignKeyName: "leads_tenant_id_campaign_id_fkey";
            columns: ["tenant_id", "campaign_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["tenant_id", "id"];
          },
          {
            foreignKeyName: "leads_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      activities: {
        Row: {
          id: string;
          tenant_id: string;
          lead_id: string;
          type: ActivityType;
          actor_id: string | null;
          occurred_at: string;
          summary: string;
          outcome: string | null;
          metadata_json: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          tenant_id: string;
          lead_id: string;
          type: ActivityType;
          actor_id?: string | null;
          occurred_at?: string;
          summary: string;
          outcome?: string | null;
          metadata_json?: Json;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "activities_tenant_id_lead_id_fkey";
            columns: ["tenant_id", "lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["tenant_id", "id"];
          },
          {
            foreignKeyName: "activities_actor_id_fkey";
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
      create_icp_version: {
        Args: {
          p_tenant_id: string;
          p_config_key: string;
          p_name: string;
          p_criteria_json?: Json;
          p_exclusions_json?: Json;
          p_weights_json?: Json;
          p_custom_questions_json?: Json;
          p_notes?: string | null;
        };
        Returns: Database["public"]["Tables"]["icp_configs"]["Row"];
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
      campaign_status: CampaignStatus;
      verification_status: VerificationStatus;
      evidence_entity_type: EvidenceEntityType;
      lead_status: LeadStatus;
      activity_type: ActivityType;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
