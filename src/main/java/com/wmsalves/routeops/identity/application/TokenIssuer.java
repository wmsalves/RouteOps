package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.model.User;

import java.util.UUID;

public interface TokenIssuer {

    /** A sessão é nula quando o acesso não pode ser renovado, como na demonstração. */
    IssuedToken issue(User user, UUID sessionId);
}
