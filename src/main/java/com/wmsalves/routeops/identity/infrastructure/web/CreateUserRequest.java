package com.wmsalves.routeops.identity.infrastructure.web;

import com.wmsalves.routeops.identity.application.CreateUserCommand;
import com.wmsalves.routeops.identity.domain.model.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateUserRequest(
        @NotBlank @Email @Size(max = 254) String email,
        @NotBlank String password,
        @NotNull Role role
) {
    CreateUserCommand toCommand() {
        return new CreateUserCommand(email, password, role);
    }
}
