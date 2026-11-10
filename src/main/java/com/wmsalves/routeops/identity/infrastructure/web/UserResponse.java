package com.wmsalves.routeops.identity.infrastructure.web;

import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.identity.domain.model.User;

import java.time.Instant;
import java.util.UUID;

public record UserResponse(UUID id, String email, Role role, boolean active, Instant createdAt) {

    static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getEmail(), user.getRole(), user.isActive(), user.getCreatedAt());
    }
}
