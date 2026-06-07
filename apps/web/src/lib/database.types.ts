/**
 * Tipos de la base de datos (SPEC.md §4.3 / migración 0001_init.sql).
 *
 * Mantener en sync con `supabase/migrations/`. En un proyecto con CLI de
 * Supabase esto se autogenera; acá lo escribimos a mano para el MVP.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type SessionStatus = "abierta" | "completada" | "archivada";
export type MessageRole = "user" | "assistant" | "system";
export type AssumptionSource = "usuario" | "balance" | "mercado" | "ia";
export type Verdict = "verde" | "rojo";

export interface Database {
  public: {
    Tables: {
      companies: {
        Row: { id: string; name: string; created_at: string };
        Insert: { id?: string; name: string; created_at?: string };
        Update: { id?: string; name?: string; created_at?: string };
        Relationships: [];
      };
      balances: {
        Row: {
          id: string;
          company_id: string;
          raw_text: string | null;
          parsed_json: Json | null;
          fiscal_year: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          raw_text?: string | null;
          parsed_json?: Json | null;
          fiscal_year?: number | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          raw_text?: string | null;
          parsed_json?: Json | null;
          fiscal_year?: number | null;
          created_at?: string;
        };
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          company_id: string;
          status: SessionStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          status?: SessionStatus;
          created_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          status?: SessionStatus;
          created_at?: string;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          session_id: string;
          role: MessageRole;
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          role: MessageRole;
          content: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          role?: MessageRole;
          content?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      assumptions: {
        Row: {
          id: string;
          session_id: string;
          key: string;
          value: string;
          source: AssumptionSource;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          key: string;
          value: string;
          source?: AssumptionSource;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          key?: string;
          value?: string;
          source?: AssumptionSource;
          created_at?: string;
        };
        Relationships: [];
      };
      company_profile: {
        Row: {
          id: string;
          company_id: string;
          actividad: string | null;
          rubro: string | null;
          modelo_venta: string | null;
          notas: string | null;
          perfil_financiero: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          actividad?: string | null;
          rubro?: string | null;
          modelo_venta?: string | null;
          notas?: string | null;
          perfil_financiero?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          actividad?: string | null;
          rubro?: string | null;
          modelo_venta?: string | null;
          notas?: string | null;
          perfil_financiero?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      market_metrics: {
        Row: { id: string; key: string; value: number; source: string; fetched_at: string };
        Insert: { id?: string; key: string; value: number; source: string; fetched_at?: string };
        Update: { id?: string; key?: string; value?: number; source?: string; fetched_at?: string };
        Relationships: [];
      };
      legal_kb: {
        Row: {
          id: string;
          tema: string;
          seccion: string;
          contenido: string;
          fuente: string;
          vigencia: string | null;
          fetched_at: string;
        };
        Insert: {
          id?: string;
          tema: string;
          seccion: string;
          contenido: string;
          fuente: string;
          vigencia?: string | null;
          fetched_at?: string;
        };
        Update: {
          id?: string;
          tema?: string;
          seccion?: string;
          contenido?: string;
          fuente?: string;
          vigencia?: string | null;
          fetched_at?: string;
        };
        Relationships: [];
      };
      simulations: {
        Row: {
          id: string;
          session_id: string;
          inputs_json: Json;
          cashflows_json: Json;
          wacc: number | null;
          npv: number | null;
          irr: number | null;
          verdict: Verdict | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          inputs_json: Json;
          cashflows_json: Json;
          wacc?: number | null;
          npv?: number | null;
          irr?: number | null;
          verdict?: Verdict | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          inputs_json?: Json;
          cashflows_json?: Json;
          wacc?: number | null;
          npv?: number | null;
          irr?: number | null;
          verdict?: Verdict | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
