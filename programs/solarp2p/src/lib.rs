use anchor_lang::prelude::*;
use anchor_lang::system_program;

// Program ID desplegado en Solana devnet.
declare_id!("2EsFizi72FqUZecNQzMaWfKyCGEJxFBq5FxfhozjphWN");

#[program]
pub mod solarp2p {
    use super::*;

    /// La Casa Vecina (comprador) crea el canal de energia con la Casa Solar (vendedor).
    pub fn initialize_channel(
        ctx: Context<InitializeChannel>,
        price_lamports_per_kwh: u64,
        meter_authority: Pubkey,
    ) -> Result<()> {
        require!(price_lamports_per_kwh > 0, SolarError::InvalidAmount);

        let channel = &mut ctx.accounts.channel;
        channel.seller = ctx.accounts.seller.key();
        channel.buyer = ctx.accounts.buyer.key();
        channel.meter_authority = meter_authority;
        channel.price_lamports_per_kwh = price_lamports_per_kwh;
        channel.total_wh = 0;
        channel.total_lamports_paid = 0;
        channel.settlement_count = 0;
        channel.bump = ctx.bumps.channel;
        Ok(())
    }

    /// La Casa Vecina deposita SOL en el canal para pagar la energia que reciba.
    pub fn deposit(ctx: Context<Deposit>, lamports: u64) -> Result<()> {
        require!(lamports > 0, SolarError::InvalidAmount);

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                system_program::Transfer {
                    from: ctx.accounts.buyer.to_account_info(),
                    to: ctx.accounts.channel.to_account_info(),
                },
            ),
            lamports,
        )?;
        Ok(())
    }

    /// El medidor liquida la energia entregada: el contrato calcula el monto y paga a la Casa Solar.
    pub fn settle_energy(ctx: Context<SettleEnergy>, energy_wh: u64) -> Result<()> {
        require!(energy_wh > 0, SolarError::InvalidAmount);

        let channel_info = ctx.accounts.channel.to_account_info();
        let seller_info = ctx.accounts.seller.to_account_info();
        let price = ctx.accounts.channel.price_lamports_per_kwh;

        // monto = Wh x precio por kWh / 1000 (solo numeros enteros)
        let amount = (energy_wh as u128)
            .checked_mul(price as u128)
            .ok_or(SolarError::Overflow)?
            .checked_div(1000)
            .ok_or(SolarError::Overflow)? as u64;
        require!(amount > 0, SolarError::InvalidAmount);

        // El canal nunca baja de su minimo de renta
        let rent_min = Rent::get()?.minimum_balance(channel_info.data_len());
        let available = channel_info.lamports().saturating_sub(rent_min);
        require!(amount <= available, SolarError::InsufficientDeposit);

        **channel_info.try_borrow_mut_lamports()? -= amount;
        **seller_info.try_borrow_mut_lamports()? += amount;

        let channel = &mut ctx.accounts.channel;
        channel.total_wh = channel.total_wh.checked_add(energy_wh).ok_or(SolarError::Overflow)?;
        channel.total_lamports_paid = channel
            .total_lamports_paid
            .checked_add(amount)
            .ok_or(SolarError::Overflow)?;
        channel.settlement_count = channel
            .settlement_count
            .checked_add(1)
            .ok_or(SolarError::Overflow)?;

        emit!(EnergySettled {
            channel: channel.key(),
            seller: channel.seller,
            buyer: channel.buyer,
            energy_wh,
            amount_lamports: amount,
            total_wh: channel.total_wh,
            settlement_count: channel.settlement_count,
        });
        Ok(())
    }

    /// La Casa Vecina recupera el saldo que no se uso.
    pub fn withdraw(ctx: Context<Withdraw>) -> Result<()> {
        let channel_info = ctx.accounts.channel.to_account_info();
        let buyer_info = ctx.accounts.buyer.to_account_info();

        let rent_min = Rent::get()?.minimum_balance(channel_info.data_len());
        let available = channel_info.lamports().saturating_sub(rent_min);
        require!(available > 0, SolarError::InsufficientDeposit);

        **channel_info.try_borrow_mut_lamports()? -= available;
        **buyer_info.try_borrow_mut_lamports()? += available;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeChannel<'info> {
    #[account(
        init,
        payer = buyer,
        space = 8 + MeterChannel::INIT_SPACE,
        seeds = [b"channel", seller.key().as_ref(), buyer.key().as_ref()],
        bump
    )]
    pub channel: Account<'info, MeterChannel>,
    #[account(mut)]
    pub buyer: Signer<'info>,
    /// CHECK: solo se guarda su direccion como vendedor
    pub seller: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(
        mut,
        seeds = [b"channel", channel.seller.as_ref(), buyer.key().as_ref()],
        bump = channel.bump,
        has_one = buyer
    )]
    pub channel: Account<'info, MeterChannel>,
    #[account(mut)]
    pub buyer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SettleEnergy<'info> {
    #[account(
        mut,
        seeds = [b"channel", seller.key().as_ref(), channel.buyer.as_ref()],
        bump = channel.bump,
        has_one = seller,
        has_one = meter_authority
    )]
    pub channel: Account<'info, MeterChannel>,
    /// CHECK: verificado con has_one = seller
    #[account(mut)]
    pub seller: UncheckedAccount<'info>,
    pub meter_authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(
        mut,
        seeds = [b"channel", channel.seller.as_ref(), buyer.key().as_ref()],
        bump = channel.bump,
        has_one = buyer
    )]
    pub channel: Account<'info, MeterChannel>,
    #[account(mut)]
    pub buyer: Signer<'info>,
}

#[account]
#[derive(InitSpace)]
pub struct MeterChannel {
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub meter_authority: Pubkey,
    pub price_lamports_per_kwh: u64,
    pub total_wh: u64,
    pub total_lamports_paid: u64,
    pub settlement_count: u64,
    pub bump: u8,
}

#[event]
pub struct EnergySettled {
    pub channel: Pubkey,
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub energy_wh: u64,
    pub amount_lamports: u64,
    pub total_wh: u64,
    pub settlement_count: u64,
}

#[error_code]
pub enum SolarError {
    #[msg("El monto o la energia deben ser mayores que cero")]
    InvalidAmount,
    #[msg("El deposito no alcanza para esta liquidacion")]
    InsufficientDeposit,
    #[msg("Desbordamiento en el calculo")]
    Overflow,
}