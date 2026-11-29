package com.findmyjob.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.*;

@Documented
@Constraint(validatedBy = PhoneValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER })
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidPhone {
    String message() default "Invalid phone number (must be a valid 7-15 digit phone number; include country code e.g. +91)";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
