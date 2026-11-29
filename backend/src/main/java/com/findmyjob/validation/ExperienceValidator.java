package com.findmyjob.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.math.BigDecimal;

public class ExperienceValidator implements ConstraintValidator<ValidExperience, String> {

    private static final BigDecimal MIN = BigDecimal.ZERO;
    private static final BigDecimal MAX = new BigDecimal("60");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // @NotBlank handles empty
        }
        String trimmed = value.trim();
        if (!trimmed.matches("^\\d+(\\.\\d+)?$")) {
            return false;
        }
        try {
            BigDecimal num = new BigDecimal(trimmed);
            return num.compareTo(MIN) >= 0 && num.compareTo(MAX) <= 0;
        } catch (NumberFormatException e) {
            return false;
        }
    }
}
