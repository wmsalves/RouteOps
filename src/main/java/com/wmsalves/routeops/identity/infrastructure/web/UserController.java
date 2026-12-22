package com.wmsalves.routeops.identity.infrastructure.web;

import com.wmsalves.routeops.identity.application.UserService;
import com.wmsalves.routeops.identity.domain.model.Role;
import com.wmsalves.routeops.shared.infrastructure.web.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users")
@Tag(name = "Users", description = "Manage API users")
public class UserController {

    private final UserService service;

    public UserController(UserService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Create a user")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "User created"),
            @ApiResponse(responseCode = "400", description = "Invalid request or password"),
            @ApiResponse(responseCode = "403", description = "Only administrators can create users"),
            @ApiResponse(responseCode = "409", description = "Email already in use")
    })
    UserResponse create(@Valid @RequestBody CreateUserRequest request) {
        return UserResponse.from(service.create(request.toCommand()));
    }

    @GetMapping
    @Operation(summary = "List users, optionally filtered by role")
    PageResponse<UserResponse> list(@RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "20") int size,
                                    @RequestParam(required = false) Role role) {
        return PageResponse.from(service.list(role, PageResponse.newestFirst(page, size)), UserResponse::from);
    }

    @PostMapping("/{id}/deactivate")
    @Operation(summary = "Prevent a user from logging in and end their sessions; access tokens last until they expire")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "User deactivated"),
            @ApiResponse(responseCode = "404", description = "User not found"),
            @ApiResponse(responseCode = "409", description = "Users cannot deactivate themselves")
    })
    UserResponse deactivate(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return UserResponse.from(service.setActive(id, false, UUID.fromString(authentication.getName())));
    }

    @PostMapping("/{id}/activate")
    @Operation(summary = "Allow a deactivated user to log in again")
    UserResponse activate(@PathVariable UUID id, @Parameter(hidden = true) Authentication authentication) {
        return UserResponse.from(service.setActive(id, true, UUID.fromString(authentication.getName())));
    }

    @PutMapping("/{id}/password")
    @Operation(summary = "Replace a user's password and end their sessions; access tokens last until they expire")
    UserResponse resetPassword(@PathVariable UUID id, @Valid @RequestBody ResetPasswordRequest request) {
        return UserResponse.from(service.resetPassword(id, request.password()));
    }

    @PutMapping("/me/password")
    @Operation(summary = "Change your own password and end your other sessions")
    @ApiResponse(responseCode = "400", description = "Wrong current password or invalid new password")
    UserResponse changeOwnPassword(@Valid @RequestBody ChangeOwnPasswordRequest request,
                                   @Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt) {
        return UserResponse.from(service.changeOwnPassword(UUID.fromString(jwt.getSubject()),
                request.currentPassword(), request.newPassword(), AuthController.sessionOf(jwt)));
    }

    public record ResetPasswordRequest(@NotBlank String password) {
    }

    public record ChangeOwnPasswordRequest(@NotBlank String currentPassword, @NotBlank String newPassword) {
    }
}
