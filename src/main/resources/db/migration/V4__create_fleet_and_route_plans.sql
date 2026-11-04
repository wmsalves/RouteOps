CREATE TABLE drivers (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    name VARCHAR(255) NOT NULL,
    license_number VARCHAR(30) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_drivers_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT uq_drivers_user UNIQUE (user_id),
    CONSTRAINT uq_drivers_license_number UNIQUE (license_number)
);

CREATE TABLE vehicles (
    id UUID PRIMARY KEY,
    plate VARCHAR(10) NOT NULL,
    model VARCHAR(100) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_vehicles_plate UNIQUE (plate)
);

CREATE TABLE route_plans (
    id UUID PRIMARY KEY,
    driver_id UUID NOT NULL,
    vehicle_id UUID NOT NULL,
    planned_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT fk_route_plans_driver FOREIGN KEY (driver_id) REFERENCES drivers (id),
    CONSTRAINT fk_route_plans_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id)
);

CREATE INDEX idx_route_plans_driver_id ON route_plans (driver_id);
CREATE INDEX idx_route_plans_created_at ON route_plans (created_at DESC);

CREATE TABLE route_plan_stops (
    route_plan_id UUID NOT NULL,
    stop_order INTEGER NOT NULL,
    delivery_id UUID NOT NULL,
    PRIMARY KEY (route_plan_id, stop_order),
    CONSTRAINT fk_route_plan_stops_plan FOREIGN KEY (route_plan_id) REFERENCES route_plans (id),
    CONSTRAINT fk_route_plan_stops_delivery FOREIGN KEY (delivery_id) REFERENCES deliveries (id),
    CONSTRAINT uq_route_plan_stops_delivery UNIQUE (delivery_id)
);
