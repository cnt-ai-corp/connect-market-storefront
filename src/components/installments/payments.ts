import { isInstallmentsMethod } from "@/lib/utils/payment-gateway";

interface PaymentLike {
  status: string;
  payment_method?: { type: string; session_required: boolean } | null;
}

/** Whether an order paid, or is paying, through installments. Void and invalid payments do not count. */
export function hasInstallmentPayment(payments: PaymentLike[]): boolean {
  return payments.some(
    (payment) =>
      payment.status !== "void" &&
      payment.status !== "invalid" &&
      !!payment.payment_method &&
      isInstallmentsMethod(payment.payment_method),
  );
}
