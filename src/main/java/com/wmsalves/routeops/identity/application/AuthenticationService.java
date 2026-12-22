package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.InvalidCredentialsException;
import com.wmsalves.routeops.identity.domain.exception.TooManyLoginAttemptsException;
import com.wmsalves.routeops.identity.domain.model.User;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

@Service
public class AuthenticationService {

    private final UserRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final SessionService sessions;
    private final LoginAttemptLimiter limiter;
    private final String unknownUserHash;

    public AuthenticationService(UserRepository repository, PasswordEncoder passwordEncoder, SessionService sessions,
                                 LoginAttemptLimiter limiter) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.sessions = sessions;
        this.limiter = limiter;
        this.unknownUserHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    /** @param replacedToken código de renovação que o navegador já tinha, ou nulo */
    @Transactional
    public SessionTokens login(String email, String password, String clientAddress, String replacedToken) {
        String normalizedEmail = User.normalizeEmail(email);
        limiter.blockedFor(normalizedEmail, clientAddress).ifPresent(retryAfter -> {
            throw new TooManyLoginAttemptsException(retryAfter);
        });

        Optional<User> user = repository.findByEmail(normalizedEmail);
        // Compara a senha mesmo sem usuário, para o tempo de resposta não revelar quais e-mails existem.
        String hash = user.map(User::getPasswordHash).orElse(unknownUserHash);
        boolean passwordMatches = passwordEncoder.matches(password, hash);
        // Usuário desativado recebe o mesmo erro, para a resposta não revelar a situação da conta.
        if (user.isEmpty() || !passwordMatches || !user.get().isActive()) {
            limiter.recordFailure(normalizedEmail, clientAddress);
            throw new InvalidCredentialsException();
        }
        limiter.recordSuccess(normalizedEmail, clientAddress);
        return sessions.open(user.get(), replacedToken);
    }
}
