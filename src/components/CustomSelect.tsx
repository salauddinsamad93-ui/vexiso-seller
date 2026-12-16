import React from 'react';
import { WhiteSelectOption, WhiteSelectSheet } from './WhiteSelectSheet';
import { Language } from '../types/vexiso';

export type CustomSelectOption = WhiteSelectOption;

interface CustomSelectProps {
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
  lang?: Language;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
  title,
  placeholder,
  className = '',
  buttonClassName = '',
  align,
  direction,
  lang = 'en',
}) => {
  return (
    <WhiteSelectSheet
      value={value}
      options={options}
      onChange={onChange}
      disabled={disabled}
      ariaLabel={ariaLabel}
      title={title || ariaLabel}
      placeholder={placeholder}
      className={className}
      buttonClassName={buttonClassName}
      align={align}
      direction={direction}
      lang={lang}
    />
  );
};
