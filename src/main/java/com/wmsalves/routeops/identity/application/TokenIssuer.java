package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.model.User;

public interface TokenIssuer {

    IssuedToken issue(User user);
}
