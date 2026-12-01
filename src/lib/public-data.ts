import 'server-only';
import { cache } from 'react';
import { serviceClient } from './supabase/service';
import type { BusinessHour, GalleryImage, Service, Settings } from './types';

// Somente colunas públicas são selecionadas.
const SETTINGS_PUBLIC = [
  'business_name', 'tagline', 'about_text', 'whatsapp_number', 'instagram_url', 'address_line',
  'address_details', 'maps_url', 'service_info', 'extras', 'salon_rules', 'booking_instructions', 'hero_image_url',
  'about_image_url', 'booking_enabled', 'auto_confirm', 'slot_interval_minutes', 'buffer_minutes',
  'min_advance_hours', 'max_advance_days', 'allow_client_cancel', 'cancel_min_hours',
  'allow_client_reschedule', 'reschedule_min_hours', 'deposit_amount', 'pix_key', 'pix_key_type', 'pix_holder', 'pix_city',
].join(',');

export const getSettings = cache(async (): Promise<Settings> => {
  const { data, error } = await serviceClient().from('settings').select(SETTINGS_PUBLIC).eq('id', true).single();
  if (error) throw new Error('Falha ao carregar configurações');
  return data as unknown as Settings;
});

export const getActiveServices = cache(async (): Promise<Service[]> => {
  const { data, error } = await serviceClient()
    .from('services')
    .select('id,name,description,price,duration_minutes,duration_label,image_url,is_active,display_order')
    .eq('is_active', true)
    .is('archived_at', null)
    .order('display_order')
    .order('name');
  if (error) throw new Error('Falha ao carregar serviços');
  return (data ?? []) as Service[];
});

export const getGallery = cache(async (): Promise<GalleryImage[]> => {
  const { data, error } = await serviceClient()
    .from('gallery_images')
    .select('id,image_url,alt_text,is_published,display_order,storage_path')
    .eq('is_published', true)
    .order('display_order')
    .order('created_at', { ascending: false })
    .limit(48);
  if (error) throw new Error('Falha ao carregar galeria');
  return (data ?? []) as GalleryImage[];
});

export const getBusinessHours = cache(async (): Promise<BusinessHour[]> => {
  const { data, error } = await serviceClient()
    .from('business_hours')
    .select('id,weekday,start_time,end_time')
    .order('weekday')
    .order('start_time');
  if (error) throw new Error('Falha ao carregar horários');
  return (data ?? []) as BusinessHour[];
});
