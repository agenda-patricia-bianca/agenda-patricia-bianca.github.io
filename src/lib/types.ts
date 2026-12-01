export type Settings = {
  business_name: string;
  tagline: string | null;
  about_text: string | null;
  whatsapp_number: string | null;
  instagram_url: string | null;
  address_line: string | null;
  address_details: string | null;
  maps_url: string | null;
  service_info: string | null;
  /** Extras exibidos abaixo dos serviços: um por linha, "Nome: valor". */
  extras: string | null;
  salon_rules: string | null;
  booking_instructions: string | null;
  hero_image_url: string | null;
  about_image_url: string | null;
  booking_enabled: boolean;
  auto_confirm: boolean;
  slot_interval_minutes: number;
  buffer_minutes: number;
  min_advance_hours: number;
  max_advance_days: number;
  allow_client_cancel: boolean;
  cancel_min_hours: number;
  allow_client_reschedule: boolean;
  reschedule_min_hours: number;
  deposit_amount: string | null;
  pix_key: string | null;
  pix_key_type: 'cpf' | 'cnpj' | 'telefone' | 'email' | 'aleatoria' | null;
  pix_holder: string | null;
  pix_city: string | null;
};

export type Service = {
  id: string;
  name: string;
  description: string | null;
  price: string;
  duration_minutes: number;
  /** Texto opcional exibido no site (ex.: "2h30 a 3h"); a agenda usa duration_minutes. */
  duration_label?: string | null;
  image_url: string | null;
  is_active: boolean;
  display_order: number;
  archived_at?: string | null;
};

export type BusinessHour = { id: string; weekday: number; start_time: string; end_time: string };
export type GalleryImage = { id: string; image_url: string; alt_text: string | null; is_published: boolean; display_order: number; storage_path: string | null };

export type PublicBooking = {
  code: string;
  name: string;
  service_name: string;
  service_id: string;
  starts_at: string;
  ends_at: string;
  duration_minutes: number;
  total_price: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
  can_cancel: boolean;
  can_reschedule: boolean;
  cancel_min_hours: number;
  reschedule_min_hours: number;
  deposit_due?: string | number;
  deposit_paid?: boolean;
  pix_reported_at?: string | null;
  pix_check?: 'received' | 'not_found' | null;
};

export type Appointment = {
  id: string;
  code: string;
  client_id: string;
  booked_name: string;
  service_id: string;
  service_name: string;
  duration_minutes: number;
  starts_at: string;
  ends_at: string;
  status: PublicBooking['status'];
  total_price: string;
  amount_paid: string;
  payment_status: 'pending' | 'partial' | 'paid';
  client_notes: string | null;
  internal_notes: string | null;
  source: 'online' | 'admin';
  cancel_reason: string | null;
  cancelled_by: string | null;
  reschedule_count: number;
  created_at: string;
  deposit_due?: string;
  pix_reported_at?: string | null;
  pix_check?: 'received' | 'not_found' | null;
  clients?: { id: string; name: string; phone: string | null } | null;
};

export type Payment = {
  id: string;
  appointment_id: string;
  amount: string;
  paid_on: string;
  method: 'pix' | 'dinheiro' | 'cartao' | 'outro';
  notes: string | null;
  overpayment_authorized: boolean;
  override_reason: string | null;
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
};

export type Client = {
  id: string;
  name: string;
  phone: string | null;
  internal_notes: string | null;
  anonymized_at: string | null;
  created_at: string;
};
