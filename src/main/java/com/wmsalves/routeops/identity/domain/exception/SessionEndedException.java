package com.wmsalves.routeops.identity.domain.exception;

/** Não diz o motivo: quem apresenta um código copiado não precisa saber que foi descoberto. */
public class SessionEndedException extends RuntimeException {

    public SessionEndedException() {
        super("The session has ended; sign in again");
    }
}
