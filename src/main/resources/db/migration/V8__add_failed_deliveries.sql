ALTER TABLE deliveries DROP CONSTRAINT chk_deliveries_status;
ALTER TABLE deliveries ADD CONSTRAINT chk_deliveries_status
    CHECK (status IN ('CREATED', 'PLANNED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'CANCELLED'));
ALTER TABLE deliveries ADD COLUMN failure_reason VARCHAR(30);
ALTER TABLE deliveries ADD CONSTRAINT chk_deliveries_failure_reason
    CHECK (failure_reason IN ('RECIPIENT_ABSENT', 'REFUSED', 'ADDRESS_NOT_FOUND', 'OTHER'));

-- Reagendar cria outra entrega e mantém esta como registro da tentativa que falhou.
ALTER TABLE deliveries ADD COLUMN rescheduled_as UUID;
ALTER TABLE deliveries ADD CONSTRAINT fk_deliveries_rescheduled_as
    FOREIGN KEY (rescheduled_as) REFERENCES deliveries (id);
