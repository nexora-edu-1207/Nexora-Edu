import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://iyixnwhwbsthrmwqrwax.supabase.co';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml5aXhud2h3YnN0aHJtd3Fyd2F4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNDc4MDEsImV4cCI6MjExMTYyMzgwMX0.oBG2wD0m2S3zL8xtn1vsmMZ_Q3jQYyTNb6txE665rB4';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    lock: async (name: any, acquireTimeout: any, fn: any) => {
      return await fn();
    }
  },
});
