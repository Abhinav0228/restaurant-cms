import { Pipe, PipeTransform } from '@angular/core';
import { elapsed, formatMoney } from '@shared/utils/format';

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(amount: number | null | undefined, currency = 'INR') {
    return formatMoney(amount ?? 0, currency);
  }
}

@Pipe({ name: 'elapsed' })
export class ElapsedPipe implements PipeTransform {
  transform(fromIso: string | null, now?: number) {
    return elapsed(fromIso, now);
  }
}
