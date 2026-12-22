package com.wmsalves.routeops.identity.application;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

/** Código que renova o acesso: diz qual é a sessão e prova que quem o envia a abriu. */
record RenewalToken(UUID sessionId, String secret) {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int SECRET_BYTES = 32;

    static RenewalToken generate(UUID sessionId) {
        byte[] bytes = new byte[SECRET_BYTES];
        RANDOM.nextBytes(bytes);
        return new RenewalToken(sessionId, Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
    }

    static Optional<RenewalToken> parse(String value) {
        int separator = value == null ? -1 : value.indexOf('.');
        if (separator < 0) {
            return Optional.empty();
        }
        try {
            return Optional.of(new RenewalToken(UUID.fromString(value.substring(0, separator)),
                    value.substring(separator + 1)));
        } catch (IllegalArgumentException exception) {
            return Optional.empty();
        }
    }

    String value() {
        return sessionId + "." + secret;
    }

    /** O segredo é aleatório e longo, então um hash simples basta; o BCrypt existe para senhas escolhidas por pessoas. */
    String hash() {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(exception);
        }
    }

    @Override
    public String toString() {
        return "RenewalToken[sessionId=" + sessionId + "]";
    }
}
