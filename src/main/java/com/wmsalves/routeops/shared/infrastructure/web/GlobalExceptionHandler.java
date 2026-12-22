package com.wmsalves.routeops.shared.infrastructure.web;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryActionNotAllowedException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotEditableException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotFoundException;
import com.wmsalves.routeops.deliveries.domain.exception.DeliveryVersionConflictException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryDetailsException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryStatusTransitionException;
import com.wmsalves.routeops.fleet.domain.exception.DriverAlreadyRegisteredException;
import com.wmsalves.routeops.fleet.domain.exception.DriverNotFoundException;
import com.wmsalves.routeops.fleet.domain.exception.InvalidDriverUserException;
import com.wmsalves.routeops.fleet.domain.exception.VehicleAlreadyRegisteredException;
import com.wmsalves.routeops.fleet.domain.exception.VehicleNotFoundException;
import com.wmsalves.routeops.geocoding.domain.AddressSearchUnavailableException;
import com.wmsalves.routeops.identity.domain.exception.CannotDeactivateSelfException;
import com.wmsalves.routeops.identity.domain.exception.EmailAlreadyInUseException;
import com.wmsalves.routeops.identity.domain.exception.InvalidCredentialsException;
import com.wmsalves.routeops.identity.domain.exception.InvalidPasswordException;
import com.wmsalves.routeops.identity.domain.exception.SessionEndedException;
import com.wmsalves.routeops.identity.domain.exception.TooManyLoginAttemptsException;
import com.wmsalves.routeops.identity.domain.exception.UserNotFoundException;
import com.wmsalves.routeops.identity.domain.exception.WrongCurrentPasswordException;
import com.wmsalves.routeops.planning.domain.exception.InvalidRoutePlanException;
import com.wmsalves.routeops.planning.domain.exception.RoutePlanConflictException;
import com.wmsalves.routeops.planning.domain.exception.RoutePlanNotFoundException;
import com.wmsalves.routeops.tracking.application.TrackingLinkNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.net.URI;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Tem a maior precedência para vencer o ProblemDetailsExceptionHandler registrado por
 * spring.mvc.problemdetails.enabled, que, do contrário, trataria as exceções do MVC abaixo e
 * omitiria os erros por campo. Ele continua cobrindo as exceções do MVC não listadas aqui.
 */
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(DeliveryNotFoundException.class)
    ResponseEntity<ProblemDetail> handleNotFound(DeliveryNotFoundException exception,
                                                  HttpServletRequest request) {
        return problem(HttpStatus.NOT_FOUND, "Delivery not found", exception.getMessage(), request);
    }

    @ExceptionHandler(TrackingLinkNotFoundException.class)
    ResponseEntity<ProblemDetail> handleTrackingLinkNotFound(TrackingLinkNotFoundException exception,
                                                              HttpServletRequest request) {
        return problem(HttpStatus.NOT_FOUND, "Tracking link not found", exception.getMessage(), request);
    }

    @ExceptionHandler(InvalidDeliveryStatusTransitionException.class)
    ResponseEntity<ProblemDetail> handleInvalidTransition(InvalidDeliveryStatusTransitionException exception,
                                                           HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Invalid delivery status transition", exception.getMessage(), request);
    }

    @ExceptionHandler(DeliveryActionNotAllowedException.class)
    ResponseEntity<ProblemDetail> handleActionNotAllowed(DeliveryActionNotAllowedException exception,
                                                          HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Delivery action not allowed", exception.getMessage(), request);
    }

    @ExceptionHandler(DeliveryNotEditableException.class)
    ResponseEntity<ProblemDetail> handleNotEditable(DeliveryNotEditableException exception,
                                                     HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Delivery not editable", exception.getMessage(), request);
    }

    @ExceptionHandler(DeliveryVersionConflictException.class)
    ResponseEntity<ProblemDetail> handleVersionConflict(DeliveryVersionConflictException exception,
                                                         HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Delivery version conflict", exception.getMessage(), request);
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ProblemDetail> handleConcurrentModification(OptimisticLockingFailureException exception,
                                                                HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Delivery version conflict",
                "The delivery was modified by another request; reload it and try again", request);
    }

    @ExceptionHandler({DriverNotFoundException.class, VehicleNotFoundException.class,
            RoutePlanNotFoundException.class})
    ResponseEntity<ProblemDetail> handleResourceNotFound(RuntimeException exception, HttpServletRequest request) {
        return problem(HttpStatus.NOT_FOUND, "Resource not found", exception.getMessage(), request);
    }

    @ExceptionHandler({DriverAlreadyRegisteredException.class, VehicleAlreadyRegisteredException.class})
    ResponseEntity<ProblemDetail> handleAlreadyRegistered(RuntimeException exception, HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Resource already registered", exception.getMessage(), request);
    }

    @ExceptionHandler(RoutePlanConflictException.class)
    ResponseEntity<ProblemDetail> handleRoutePlanConflict(RoutePlanConflictException exception,
                                                           HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Route plan conflict", exception.getMessage(), request);
    }

    @ExceptionHandler({InvalidDriverUserException.class, InvalidRoutePlanException.class,
            InvalidDeliveryDetailsException.class})
    ResponseEntity<ProblemDetail> handleInvalidReference(RuntimeException exception, HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, "Invalid request", exception.getMessage(), request);
    }

    @ExceptionHandler(AddressSearchUnavailableException.class)
    ResponseEntity<ProblemDetail> handleAddressSearchUnavailable(AddressSearchUnavailableException exception,
                                                                  HttpServletRequest request) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "Address search unavailable", exception.getMessage(), request);
    }

    @ExceptionHandler(TooManyLoginAttemptsException.class)
    ResponseEntity<ProblemDetail> handleTooManyAttempts(TooManyLoginAttemptsException exception,
                                                         HttpServletRequest request) {
        // Arredonda para cima: dizer 0 segundos faria o cliente repetir antes de a janela terminar.
        long retryAfterSeconds = exception.getRetryAfter().plusMillis(999).toSeconds();
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(retryAfterSeconds))
                .body(createProblem(HttpStatus.TOO_MANY_REQUESTS, "Too many login attempts", exception.getMessage(), request));
    }

    @ExceptionHandler(UserNotFoundException.class)
    ResponseEntity<ProblemDetail> handleUserNotFound(UserNotFoundException exception, HttpServletRequest request) {
        return problem(HttpStatus.NOT_FOUND, "Resource not found", exception.getMessage(), request);
    }

    @ExceptionHandler(CannotDeactivateSelfException.class)
    ResponseEntity<ProblemDetail> handleCannotDeactivateSelf(CannotDeactivateSelfException exception,
                                                              HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Cannot deactivate yourself", exception.getMessage(), request);
    }

    @ExceptionHandler(WrongCurrentPasswordException.class)
    ResponseEntity<ProblemDetail> handleWrongCurrentPassword(WrongCurrentPasswordException exception,
                                                              HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, "Wrong current password", exception.getMessage(), request);
    }

    @ExceptionHandler(InvalidCredentialsException.class)
    ResponseEntity<ProblemDetail> handleInvalidCredentials(InvalidCredentialsException exception,
                                                            HttpServletRequest request) {
        return problem(HttpStatus.UNAUTHORIZED, "Invalid credentials", exception.getMessage(), request);
    }

    @ExceptionHandler(SessionEndedException.class)
    ResponseEntity<ProblemDetail> handleSessionEnded(SessionEndedException exception, HttpServletRequest request) {
        return problem(HttpStatus.UNAUTHORIZED, "Session ended", exception.getMessage(), request);
    }

    @ExceptionHandler(InvalidPasswordException.class)
    ResponseEntity<ProblemDetail> handleInvalidPassword(InvalidPasswordException exception,
                                                         HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, "Invalid password", exception.getMessage(), request);
    }

    @ExceptionHandler(EmailAlreadyInUseException.class)
    ResponseEntity<ProblemDetail> handleEmailAlreadyInUse(EmailAlreadyInUseException exception,
                                                           HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Email already in use", exception.getMessage(), request);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ProblemDetail> handleValidation(MethodArgumentNotValidException exception,
                                                    HttpServletRequest request) {
        ProblemDetail detail = createProblem(HttpStatus.BAD_REQUEST, "Request validation failed",
                "One or more fields are invalid", request);
        Map<String, String> errors = new LinkedHashMap<>();
        for (FieldError error : exception.getBindingResult().getFieldErrors()) {
            errors.putIfAbsent(error.getField(), error.getDefaultMessage());
        }
        detail.setProperty("errors", errors);
        return ResponseEntity.badRequest().body(detail);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> handleUnreadable(HttpMessageNotReadableException exception,
                                                    HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, "Malformed request", "The request body is missing or invalid", request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ProblemDetail> handleTypeMismatch(MethodArgumentTypeMismatchException exception,
                                                      HttpServletRequest request) {
        return problem(HttpStatus.BAD_REQUEST, "Invalid parameter",
                "Parameter '%s' has an invalid value".formatted(exception.getName()), request);
    }

    private ResponseEntity<ProblemDetail> problem(HttpStatus status, String title, String detail,
                                                   HttpServletRequest request) {
        return ResponseEntity.status(status).body(createProblem(status, title, detail, request));
    }

    private ProblemDetail createProblem(HttpStatus status, String title, String detail,
                                        HttpServletRequest request) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        problem.setType(URI.create("https://routeops.dev/problems/" + status.value()));
        problem.setInstance(URI.create(request.getRequestURI()));
        return problem;
    }
}
