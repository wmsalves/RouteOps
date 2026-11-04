package com.wmsalves.routeops.identity.application;

import com.wmsalves.routeops.identity.domain.model.Role;

public record CreateUserCommand(String email, String password, Role role) {
}
