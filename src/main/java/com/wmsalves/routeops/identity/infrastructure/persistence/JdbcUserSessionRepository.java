package com.wmsalves.routeops.identity.infrastructure.persistence;

import com.wmsalves.routeops.identity.application.UserSession;
import com.wmsalves.routeops.identity.application.UserSessionRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

@Repository
class JdbcUserSessionRepository implements UserSessionRepository {

    private final JdbcClient jdbc;

    JdbcUserSessionRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void create(UserSession session) {
        jdbc.sql("""
                        INSERT INTO user_sessions (id, user_id, token_hash, renewed_at, created_at, expires_at)
                        VALUES (:id, :userId, :tokenHash, :renewedAt, :createdAt, :expiresAt)""")
                .param("id", session.id())
                .param("userId", session.userId())
                .param("tokenHash", session.tokenHash())
                .param("renewedAt", utc(session.renewedAt()))
                .param("createdAt", utc(session.createdAt()))
                .param("expiresAt", utc(session.expiresAt()))
                .update();
    }

    @Override
    public Optional<UserSession> findById(UUID id) {
        return jdbc.sql("SELECT * FROM user_sessions WHERE id = :id").param("id", id)
                .query(JdbcUserSessionRepository::toSession).optional();
    }

    @Override
    public boolean renew(UUID id, String expectedHash, String newHash, Instant renewedAt, Instant expiresAt) {
        return jdbc.sql("""
                        UPDATE user_sessions SET previous_token_hash = token_hash, token_hash = :newHash,
                            renewed_at = :renewedAt, expires_at = :expiresAt
                        WHERE id = :id AND token_hash = :expectedHash""")
                .param("newHash", newHash)
                .param("renewedAt", utc(renewedAt))
                .param("expiresAt", utc(expiresAt))
                .param("id", id)
                .param("expectedHash", expectedHash)
                .update() == 1;
    }

    @Override
    public void delete(UUID id) {
        jdbc.sql("DELETE FROM user_sessions WHERE id = :id").param("id", id).update();
    }

    @Override
    public void deleteByUser(UUID userId) {
        jdbc.sql("DELETE FROM user_sessions WHERE user_id = :userId").param("userId", userId).update();
    }

    @Override
    public void deleteByUserExcept(UUID userId, UUID keptSessionId) {
        jdbc.sql("DELETE FROM user_sessions WHERE user_id = :userId AND id <> :keptId")
                .param("userId", userId).param("keptId", keptSessionId).update();
    }

    @Override
    public void deleteExpired(Instant now) {
        jdbc.sql("DELETE FROM user_sessions WHERE expires_at <= :now").param("now", utc(now)).update();
    }

    private static UserSession toSession(ResultSet row, int index) throws SQLException {
        return new UserSession(row.getObject("id", UUID.class), row.getObject("user_id", UUID.class),
                row.getString("token_hash"), row.getString("previous_token_hash"), instant(row, "renewed_at"),
                instant(row, "created_at"), instant(row, "expires_at"));
    }

    private static Instant instant(ResultSet row, String column) throws SQLException {
        return row.getObject(column, OffsetDateTime.class).toInstant();
    }

    private static OffsetDateTime utc(Instant instant) {
        return instant.atOffset(ZoneOffset.UTC);
    }
}
