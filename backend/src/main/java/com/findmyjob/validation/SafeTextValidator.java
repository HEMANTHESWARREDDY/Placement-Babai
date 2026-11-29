package com.findmyjob.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.regex.Pattern;

public class SafeTextValidator implements ConstraintValidator<SafeText, String> {

    private static final Pattern UNSAFE_HTML_PATTERN = Pattern.compile(
            "<[^>]*>|javascript:|on\\w+\\s*=",
            Pattern.CASE_INSENSITIVE
    );

    private int maxLength = 500;

    @Override
    public void initialize(SafeText constraintAnnotation) {
        this.maxLength = constraintAnnotation.maxLength();
    }

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // optional field
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            return false;
        }
        return !UNSAFE_HTML_PATTERN.matcher(trimmed).find();
    }
}
