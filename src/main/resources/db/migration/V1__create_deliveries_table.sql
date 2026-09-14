CREATE TABLE deliveries (
    id UUID PRIMARY KEY,
    description VARCHAR(255) NOT NULL,
    pickup_address VARCHAR(500) NOT NULL,
    pickup_latitude NUMERIC(9, 6) NOT NULL,
    pickup_longitude NUMERIC(9, 6) NOT NULL,
    delivery_address VARCHAR(500) NOT NULL,
    delivery_latitude NUMERIC(9, 6) NOT NULL,
    delivery_longitude NUMERIC(9, 6) NOT NULL,
    priority VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT chk_deliveries_priority CHECK (priority IN ('LOW', 'NORMAL', 'HIGH')),
    CONSTRAINT chk_deliveries_status CHECK (status IN ('CREATED', 'PLANNED', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED')),
    CONSTRAINT chk_pickup_latitude CHECK (pickup_latitude BETWEEN -90 AND 90),
    CONSTRAINT chk_pickup_longitude CHECK (pickup_longitude BETWEEN -180 AND 180),
    CONSTRAINT chk_delivery_latitude CHECK (delivery_latitude BETWEEN -90 AND 90),
    CONSTRAINT chk_delivery_longitude CHECK (delivery_longitude BETWEEN -180 AND 180)
);

CREATE INDEX idx_deliveries_created_at ON deliveries (created_at DESC);
CREATE INDEX idx_deliveries_status ON deliveries (status);
