package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.SessionEndedException;
import com.wmsalves.routeops.identity.domain.model.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * O acesso (JWT) vale poucos minutos e não é consultado no banco; a sessão, que o renova, é. Encerrar uma sessão impede
 * a próxima renovação, e o acesso já emitido termina sozinho.
 */
@Service
public class SessionService {

    /** Duas abas dividem o cookie e podem renovar juntas; a segunda chega com o código que a primeira acabou de trocar. */
    static final Duration REUSE_TOLERANCE = Duration.ofSeconds(30);

    private static final Logger log = LoggerFactory.getLogger(SessionService.class);

    private final UserSessionRepository sessions;
    private final UserRepository users;
    private final TokenIssuer tokenIssuer;
    private final SessionSettings settings;
    private final Clock clock;

    public SessionService(UserSessionRepository sessions, UserRepository users, TokenIssuer tokenIssuer,
                          SessionSettings settings, Clock clock) {
        this.sessions = sessions;
        this.users = users;
        this.tokenIssuer = tokenIssuer;
        this.settings = settings;
        this.clock = clock;
    }

    /** O código anterior do navegador, se houver, deixa de valer: o cookie dele vai ser substituído. */
    @Transactional
    public SessionTokens open(User user, String replacedToken) {
        Instant now = clock.instant();
        sessions.deleteExpired(now);
        end(replacedToken);
        RenewalToken token = RenewalToken.generate(UUID.randomUUID());
        Instant expiresAt = expiry(now, now);
        sessions.create(new UserSession(token.sessionId(), user.getId(), token.hash(), null, now, now, expiresAt));
        return tokens(user, token, now, expiresAt);
    }

    /** Encerrar a sessão e recusar o pedido acontecem juntos, então a exceção não pode desfazer a exclusão. */
    @Transactional(noRollbackFor = SessionEndedException.class)
    public SessionTokens renew(String presentedToken) {
        RenewalToken presented = RenewalToken.parse(presentedToken).orElseThrow(SessionEndedException::new);
        Instant now = clock.instant();
        UserSession session = sessions.findById(presented.sessionId()).orElseThrow(SessionEndedException::new);
        User user = users.findById(session.userId()).filter(User::isActive).orElse(null);
        if (user == null || !session.expiresAt().isAfter(now)) {
            sessions.delete(session.id());
            throw new SessionEndedException();
        }

        RenewalToken next = RenewalToken.generate(session.id());
        Instant expiresAt = expiry(session.createdAt(), now);
        if (sessions.renew(session.id(), presented.hash(), next.hash(), now, expiresAt)) {
            return tokens(user, next, now, expiresAt);
        }
        // Lê de novo: a renovação que chegou antes pode ter terminado depois da primeira leitura.
        UserSession current = sessions.findById(session.id()).orElseThrow(SessionEndedException::new);
        if (presented.hash().equals(current.previousTokenHash())
                && !now.isAfter(current.renewedAt().plus(REUSE_TOLERANCE))) {
            return new SessionTokens(tokenIssuer.issue(user, session.id()), null, null);
        }
        log.warn("A replaced renewal token was used again; ending session {} of user {}", session.id(), user.getId());
        sessions.delete(session.id());
        throw new SessionEndedException();
    }

    /** Sair sem sessão, ou com uma que já terminou, não é erro. */
    @Transactional
    public void end(String presentedToken) {
        RenewalToken.parse(presentedToken).ifPresent(presented -> sessions.findById(presented.sessionId())
                .filter(session -> presented.hash().equals(session.tokenHash())
                        || presented.hash().equals(session.previousTokenHash()))
                .ifPresent(session -> sessions.delete(session.id())));
    }

    /** Sem saber qual é a sessão atual, encerra todas. */
    @Transactional
    public void endOthers(UUID userId, UUID currentSessionId) {
        if (currentSessionId == null) {
            sessions.deleteByUser(userId);
        } else {
            sessions.deleteByUserExcept(userId, currentSessionId);
        }
    }

    private SessionTokens tokens(User user, RenewalToken token, Instant now, Instant expiresAt) {
        return new SessionTokens(tokenIssuer.issue(user, token.sessionId()), token.value(),
                Duration.between(now, expiresAt));
    }

    private Instant expiry(Instant createdAt, Instant now) {
        Instant idle = now.plus(settings.idleTimeout());
        Instant limit = createdAt.plus(settings.lifetime());
        return idle.isBefore(limit) ? idle : limit;
    }
}
