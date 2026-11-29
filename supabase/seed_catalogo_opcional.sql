-- =============================================================================
-- OPCIONAL — ponto de partida com base no perfil @patriciaabiancaa_nails.
-- NÃO é aplicado automaticamente. Revise antes de rodar no SQL Editor.
--
-- * Os serviços vêm dos destaques e da bio do Instagram.
-- * PREÇOS e DURAÇÕES não aparecem no perfil: estão como R$ 0,00 e 120 min só
--   para o banco aceitar. Ajuste cada um no painel (Serviços) antes de ativar.
-- * Todos entram DESATIVADOS (is_active = false): nada aparece no site até você
--   revisar e marcar "Disponível para agendamento".
-- =============================================================================

insert into public.services (name, description, price, duration_minutes, is_active, display_order) values
  ('Alongamento no molde F1',
   'Técnica com molde pré-formatado para construir as unhas, com acabamento uniforme e bem definido.',
   0.00, 120, false, 1),
  ('Soft gel',
   'Alongamento com tips de gel macio, leve e natural. Formato e decoração à sua escolha.',
   0.00, 120, false, 2),
  ('Banho em gel',
   'Camada de gel sobre a unha natural para mais resistência e brilho. Formato e decoração à sua escolha.',
   0.00, 120, false, 3),
  ('Esmaltação em gel',
   'Esmaltação com acabamento brilhante e longa duração.',
   0.00, 120, false, 4),
  ('Esmaltação tradicional',
   'Manicure com esmaltação tradicional.',
   0.00, 120, false, 5),
  ('Pedicure',
   'Cuidado completo dos pés com esmaltação.',
   0.00, 120, false, 6);

-- Dados públicos do perfil. Edite pelo painel quando quiser.
update public.settings set
  tagline         = 'Eleve sua autoestima',
  whatsapp_number = '5511997295968',
  instagram_url   = 'https://www.instagram.com/patriciaabiancaa_nails/',
  address_line    = 'Cajamar · SP'
where id;

-- As regras do salão (destaque "IMPORTANTE" no Instagram) e o valor do sinal
-- ficam para a Patrícia preencher em Configurações.
