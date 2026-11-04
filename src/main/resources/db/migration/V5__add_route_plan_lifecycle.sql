ALTER TABLE route_plans ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'PLANNED';
ALTER TABLE route_plans ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE route_plans ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE;
UPDATE route_plans SET updated_at = created_at;
ALTER TABLE route_plans ALTER COLUMN updated_at SET NOT NULL;
ALTER TABLE route_plans ADD CONSTRAINT chk_route_plans_status
    CHECK (status IN ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'));

-- Um plano cancelado mantém suas paradas como histórico, e a entrega liberada pode entrar em outro plano.
-- Dois planos simultâneos continuam impedidos pelo bloqueio otimista da entrega ao sair de CREATED.
ALTER TABLE route_plan_stops DROP CONSTRAINT uq_route_plan_stops_delivery;
CREATE INDEX idx_route_plan_stops_delivery_id ON route_plan_stops (delivery_id);
