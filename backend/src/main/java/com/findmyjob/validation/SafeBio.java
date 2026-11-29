package com.findmyjob.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.*;

@Documented
@Constraint(validatedBy = SafeBioValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER })
@Retention(RetentionPolicy.RUNTIME)
public @interface SafeBio {
    String message() default "Short bio must be 50-500 characters and must not contain HTML tags or scripts";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}
