-- As rotas passam a sair de um centro de distribuição, então a coleta por entrega deixa de existir.
ALTER TABLE deliveries DROP CONSTRAINT chk_pickup_latitude;
ALTER TABLE deliveries DROP CONSTRAINT chk_pickup_longitude;
ALTER TABLE deliveries DROP COLUMN pickup_address;
ALTER TABLE deliveries DROP COLUMN pickup_latitude;
ALTER TABLE deliveries DROP COLUMN pickup_longitude;

-- Os valores padrão existem apenas para preencher as linhas antigas; a aplicação sempre informa os seus.
ALTER TABLE deliveries ADD COLUMN weight_kg INTEGER NOT NULL DEFAULT 1;
ALTER TABLE deliveries ADD COLUMN window_start TIME NOT NULL DEFAULT '08:00:00';
ALTER TABLE deliveries ADD COLUMN window_end TIME NOT NULL DEFAULT '18:00:00';
ALTER TABLE deliveries ADD CONSTRAINT chk_deliveries_weight CHECK (weight_kg > 0);
ALTER TABLE deliveries ADD CONSTRAINT chk_deliveries_window CHECK (window_start < window_end);

ALTER TABLE vehicles ADD COLUMN capacity_kg INTEGER NOT NULL DEFAULT 650;
ALTER TABLE vehicles ADD CONSTRAINT chk_vehicles_capacity CHECK (capacity_kg > 0);

-- Planos antigos não têm horário nem distância previstos, por isso estas colunas aceitam nulo.
ALTER TABLE route_plans ADD COLUMN distance_km DOUBLE PRECISION;
ALTER TABLE route_plan_stops ADD COLUMN planned_arrival TIME;
CREATE INDEX idx_route_plans_planned_date ON route_plans (planned_date);
