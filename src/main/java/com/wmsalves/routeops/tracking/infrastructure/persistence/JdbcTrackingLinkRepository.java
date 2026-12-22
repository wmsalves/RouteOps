package com.wmsalves.routeops.tracking.infrastructure.persistence;

import com.wmsalves.routeops.tracking.application.TrackingLinkRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

@Repository
class JdbcTrackingLinkRepository implements TrackingLinkRepository {

    private final JdbcClient jdbc;

    JdbcTrackingLinkRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public String findOrCreate(UUID deliveryId, String code, Instant createdAt) {
        jdbc.sql("""
                        INSERT INTO tracking_links (code, delivery_id, created_at)
                        VALUES (:code, :deliveryId, :createdAt) ON CONFLICT DO NOTHING""")
                .param("code", code)
                .param("deliveryId", deliveryId)
                .param("createdAt", createdAt.atOffset(ZoneOffset.UTC))
                .update();
        return jdbc.sql("SELECT code FROM tracking_links WHERE delivery_id = :deliveryId")
                .param("deliveryId", deliveryId)
                .query(String.class).single();
    }

    @Override
    public Optional<UUID> findDeliveryId(String code) {
        return jdbc.sql("SELECT delivery_id FROM tracking_links WHERE code = :code")
                .param("code", code)
                .query(UUID.class).optional();
    }
}
