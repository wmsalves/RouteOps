-- Entregas encerradas antes desta versão ficam sem comprovante, por isso as colunas aceitam nulo.
ALTER TABLE deliveries ADD COLUMN received_by VARCHAR(120);
ALTER TABLE deliveries ADD COLUMN signature VARCHAR(8000);
ALTER TABLE deliveries ADD COLUMN delivered_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE deliveries ADD CONSTRAINT chk_deliveries_proof
    CHECK ((received_by IS NULL AND delivered_at IS NULL AND signature IS NULL)
        OR (received_by IS NOT NULL AND delivered_at IS NOT NULL AND status = 'DELIVERED'));
