import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { SheetField } from '@/components/table/sheet-field';
import {
    InputOTP,
    InputOTPGroup,
    InputOTPSlot,
} from '@/components/ui/input-otp';
import { OTP_MAX_LENGTH } from '@/hooks/use-two-factor-auth';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** The code from an authenticator app, one slot per digit. It takes the focus when it appears. */
export function TwoFactorCodeField({
    code,
    onChange,
    error,
}: {
    /** Empty it when the form is reset. Inertia's reset does not reach a field that React controls. */
    code: string;
    onChange: (code: string) => void;
    error: string | undefined;
}) {
    return (
        <SheetField id="code" label={t('6-digit code')} error={error}>
            {/* The look goes on the slots, since the input lies unseen over them. */}
            {({
                id,
                'aria-describedby': describedBy,
                'aria-invalid': isInvalid,
            }) => (
                <InputOTP
                    id={id}
                    aria-describedby={describedBy}
                    aria-invalid={isInvalid}
                    name="code"
                    maxLength={OTP_MAX_LENGTH}
                    value={code}
                    onChange={onChange}
                    pattern={REGEXP_ONLY_DIGITS}
                    autoFocus
                    containerClassName="w-full"
                >
                    <InputOTPGroup className="w-full">
                        {Array.from(
                            { length: OTP_MAX_LENGTH },
                            (_slot, index) => (
                                <InputOTPSlot
                                    key={index}
                                    index={index}
                                    className={cn(
                                        'h-12 w-auto min-w-0 flex-1 border-line text-body shadow-none first:rounded-l-field last:rounded-r-field',
                                        error &&
                                            'border-y-2 border-r-2 border-danger-text first:border-l-2',
                                    )}
                                />
                            ),
                        )}
                    </InputOTPGroup>
                </InputOTP>
            )}
        </SheetField>
    );
}
