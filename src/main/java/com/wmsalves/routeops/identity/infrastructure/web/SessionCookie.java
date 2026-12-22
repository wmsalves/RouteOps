package com.wmsalves.routeops.identity.infrastructure.web;

import com.wmsalves.routeops.identity.application.SessionSettings;
import com.wmsalves.routeops.identity.application.SessionTokens;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * O código de renovação nunca passa pelo JavaScript da página, então um script malicioso não consegue levá-lo embora.
 * SameSite=Strict impede outro site de usá-lo, e o caminho o deixa fora das demais chamadas.
 */
@Component
class SessionCookie {

    static final String NAME = "routeops_session";

    private final SessionSettings settings;

    SessionCookie(SessionSettings settings) {
        this.settings = settings;
    }

    String holding(SessionTokens tokens) {
        return build(tokens.renewalToken(), tokens.renewalExpiresIn());
    }

    String removed() {
        return build("", Duration.ZERO);
    }

    private String build(String value, Duration maxAge) {
        return ResponseCookie.from(NAME, value).httpOnly(true).secure(settings.secureCookie()).sameSite("Strict")
                .path("/api/v1/auth").maxAge(maxAge).build().toString();
    }
}
