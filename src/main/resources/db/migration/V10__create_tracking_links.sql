-- O código dá acesso sem login, por isso não é o id da entrega, que aparece em outras respostas da API.
CREATE TABLE tracking_links (
    code VARCHAR(32) PRIMARY KEY,
    delivery_id UUID NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_tracking_links_delivery UNIQUE (delivery_id),
    CONSTRAINT fk_tracking_links_delivery FOREIGN KEY (delivery_id) REFERENCES deliveries (id) ON DELETE CASCADE
);
