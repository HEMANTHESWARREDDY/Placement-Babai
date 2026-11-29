package com.findmyjob.validation;

import com.google.i18n.phonenumbers.NumberParseException;
import com.google.i18n.phonenumbers.PhoneNumberUtil;
import com.google.i18n.phonenumbers.Phonenumber;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class PhoneValidator implements ConstraintValidator<ValidPhone, String> {

    private static final PhoneNumberUtil PHONE_UTIL = PhoneNumberUtil.getInstance();

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true; // @NotBlank handles empty
        }
        String trimmed = value.trim();
        String digitsOnly = trimmed.replaceAll("\\D", "");
        if (digitsOnly.length() < 7 || digitsOnly.length() > 15) {
            return false;
        }
        try {
            String defaultRegion = trimmed.startsWith("+") ? "ZZ" : "IN";
            Phonenumber.PhoneNumber parsed = PHONE_UTIL.parse(trimmed, defaultRegion);
            return PHONE_UTIL.isValidNumber(parsed);
        } catch (NumberParseException e) {
            return false;
        }
    }

    public static String normalizeToE164(String value) {
        if (value == null || value.isBlank()) return null;
        String trimmed = value.trim();
        try {
            String defaultRegion = trimmed.startsWith("+") ? "ZZ" : "IN";
            Phonenumber.PhoneNumber parsed = PHONE_UTIL.parse(trimmed, defaultRegion);
            if (PHONE_UTIL.isValidNumber(parsed)) {
                return PHONE_UTIL.format(parsed, PhoneNumberUtil.PhoneNumberFormat.E164);
            }
        } catch (NumberParseException ignored) {
        }
        return "+" + trimmed.replaceAll("\\D", "");
    }
}
