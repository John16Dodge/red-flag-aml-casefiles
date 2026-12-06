import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY?.trim() || '';

export const env = {
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  supabaseUrl,
  supabaseAnonKey,
  supabaseServiceKey,
  useSupabase: Boolean(supabaseUrl && supabaseServiceKey),
  reportHideThreshold: Number(process.env.REPORT_HIDE_THRESHOLD || 3),
  hintPointCost: Number(process.env.HINT_POINT_COST || 15),
  nodeEnv: process.env.NODE_ENV || 'development'
};
