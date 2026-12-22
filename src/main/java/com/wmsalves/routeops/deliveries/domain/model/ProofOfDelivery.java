package com.wmsalves.routeops.deliveries.domain.model;

import com.wmsalves.routeops.deliveries.domain.exception.InvalidDeliveryDetailsException;

import java.time.Instant;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Quem recebeu a entrega e quando. A assinatura é opcional e guarda os traços como um caminho SVG, em um quadro de
 * 300 por 120: ocupa poucos KB, não precisa de um serviço de arquivos e só pode conter linhas.
 */
public record ProofOfDelivery(String receivedBy, String signature, Instant deliveredAt) {

    public static final int MAX_NAME_LENGTH = 120;
    public static final int MAX_SIGNATURE_LENGTH = 8000;

    private static final Pattern STEP_START = Pattern.compile("(?=[ML])");
    private static final Pattern STEP = Pattern.compile("[ML]\\d{1,3} \\d{1,3}");

    public ProofOfDelivery {
        Objects.requireNonNull(deliveredAt);
        receivedBy = receivedBy == null ? "" : receivedBy.strip();
        if (receivedBy.isEmpty() || receivedBy.length() > MAX_NAME_LENGTH) {
            throw new InvalidDeliveryDetailsException("A proof of delivery needs the name of who received it");
        }
        if (signature != null && signature.isBlank()) {
            signature = null;
        }
        if (signature != null && !isDrawing(signature)) {
            throw new InvalidDeliveryDetailsException("The signature is not a valid drawing");
        }
    }

    /** Confere passo a passo: uma única expressão repetida estouraria a pilha em uma assinatura longa. */
    private static boolean isDrawing(String signature) {
        return signature.length() <= MAX_SIGNATURE_LENGTH
                && signature.startsWith("M")
                && STEP_START.splitAsStream(signature).allMatch(step -> STEP.matcher(step).matches());
    }
}
