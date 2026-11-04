package com.wmsalves.routeops.identity.domain.model;

import java.nio.charset.StandardCharsets;

public final class PasswordPolicy {

    public static final int MIN_LENGTH = 12;

    /** O BCrypt considera no máximo 72 bytes, e um caractere acentuado ocupa mais de um byte. */
    public static final int MAX_BYTES = 72;

    private PasswordPolicy() {
    }

    public static boolean isSatisfiedBy(String password) {
        return password.length() >= MIN_LENGTH
                && password.getBytes(StandardCharsets.UTF_8).length <= MAX_BYTES;
    }
}
