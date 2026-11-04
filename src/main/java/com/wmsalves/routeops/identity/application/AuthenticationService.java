package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.exception.InvalidCredentialsException;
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
    private final TokenIssuer tokenIssuer;
    private final String unknownUserHash;

    public AuthenticationService(UserRepository repository, PasswordEncoder passwordEncoder, TokenIssuer tokenIssuer) {
        this.repository = repository;
        this.passwordEncoder = passwordEncoder;
        this.tokenIssuer = tokenIssuer;
        this.unknownUserHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Transactional(readOnly = true)
    public IssuedToken login(String email, String password) {
        Optional<User> user = repository.findByEmail(User.normalizeEmail(email));
        // Compara a senha mesmo sem usuário, para o tempo de resposta não revelar quais e-mails existem.
        String hash = user.map(User::getPasswordHash).orElse(unknownUserHash);
        boolean passwordMatches = passwordEncoder.matches(password, hash);
        if (user.isEmpty() || !passwordMatches) {
            throw new InvalidCredentialsException();
        }
        return tokenIssuer.issue(user.get());
    }
}
