package com.wmsalves.routeops.shared.infrastructure.web;

import com.wmsalves.routeops.deliveries.domain.exception.DeliveryNotFoundException;
import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryStatusTransitionException;
import jakarta.servlet.http.HttpServletRequest;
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

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(DeliveryNotFoundException.class)
    ResponseEntity<ProblemDetail> handleNotFound(DeliveryNotFoundException exception,
                                                  HttpServletRequest request) {
        return problem(HttpStatus.NOT_FOUND, "Delivery not found", exception.getMessage(), request);
    }

    @ExceptionHandler(InvalidDeliveryStatusTransitionException.class)
    ResponseEntity<ProblemDetail> handleInvalidTransition(InvalidDeliveryStatusTransitionException exception,
                                                           HttpServletRequest request) {
        return problem(HttpStatus.CONFLICT, "Invalid delivery status transition", exception.getMessage(), request);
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
