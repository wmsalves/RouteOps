package com.wmsalves.routeops;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@OpenAPIDefinition(info = @Info(
        title = "RouteOps API",
        version = "v1",
        description = "API for managing deliveries and their lifecycle"
))
public class RouteOpsApplication {

    public static void main(String[] args) {
        SpringApplication.run(RouteOpsApplication.class, args);
    }
}
