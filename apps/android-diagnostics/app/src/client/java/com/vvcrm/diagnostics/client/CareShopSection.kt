package com.vvcrm.diagnostics.client

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowOutward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.diagnostics.R
import com.vvcrm.diagnostics.ui.theme.*
import kotlinx.coroutines.delay

private const val ACCESSORIES = "https://mobimarket-ua.vercel.app/shop/accessories"

@Composable
internal fun CareShopSection(marketing: MarketingBlockDto?, afterRepair: Boolean, onOpenShop: (String) -> Unit) {
    val currentOffer = marketing?.takeIf { it.contentVersion == 2 }
    val headline = currentOffer?.headline?.takeIf(String::isNotBlank)
        ?: if (afterRepair) "Аксесуари після ремонту" else "Аксесуари до вашого телефона"
    val shopUrl = currentOffer?.shopUrl?.takeIf(String::isNotBlank) ?: ACCESSORIES
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text("Магазин МобіМаркет", color = TextSecondary, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.SemiBold)
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(24.dp),
            color = BgSurface,
            border = BorderStroke(1.dp, BorderSubtle),
        ) {
            Column {
                Image(
                    painter = painterResource(R.drawable.care_shop_accessories),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxWidth().aspectRatio(1.55f),
                )
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(
                        headline, color = TextPrimary, style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.5).sp,
                    )
                    currentOffer?.subcopy?.takeIf(String::isNotBlank)?.let {
                        Text(it, color = TextSecondary, style = MaterialTheme.typography.bodyMedium)
                    }
                    Button(
                        onClick = { onOpenShop(shopUrl) },
                        modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
                        shape = RoundedCornerShape(13.dp),
                    ) {
                        Text("Переглянути аксесуари", modifier = Modifier.weight(1f), style = MaterialTheme.typography.labelLarge)
                        Icon(Icons.Rounded.ArrowOutward, contentDescription = null, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
        val categories = currentOffer?.items.orEmpty().filter { it.category == "phones" || it.category == "trade-in" }
        if (categories.isNotEmpty()) {
            val fontScale = LocalDensity.current.fontScale
            BoxWithConstraints(Modifier.fillMaxWidth()) {
                if (categories.size == 2 && maxWidth >= 286.dp && fontScale <= 1.3f) {
                    Row(
                        modifier = Modifier.fillMaxWidth().height(IntrinsicSize.Min),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        categories.forEach { item ->
                            CareShopCategoryCard(item, Modifier.weight(1f).fillMaxHeight()) { onOpenShop(item.url) }
                        }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        categories.forEach { item ->
                            CareShopCategoryCard(item, Modifier.fillMaxWidth()) { onOpenShop(item.url) }
                        }
                    }
                }
            }
        }
        if (currentOffer != null && currentOffer.promoCode.isNotBlank() && currentOffer.promoTerms.isNotBlank()) {
            CarePromoTicket(currentOffer)
        }
    }
}

@Composable
private fun CareShopCategoryCard(item: MarketingOfferItemDto, modifier: Modifier, onClick: () -> Unit) {
    val isTradeIn = item.category == "trade-in"
    Surface(
        onClick = onClick,
        modifier = modifier,
        shape = RoundedCornerShape(20.dp),
        color = BgSurface,
        border = BorderStroke(1.dp, BorderSubtle),
    ) {
        Column {
            Box(
                modifier = Modifier.fillMaxWidth().aspectRatio(1.36f)
                    .background(if (isTradeIn) AccentCobalt else BgSecondary),
            ) {
                Image(
                    painter = painterResource(if (isTradeIn) R.drawable.care_shop_tradein else R.drawable.care_shop_devices),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.matchParentSize(),
                )
                Box(
                    modifier = Modifier.align(Alignment.TopEnd).padding(8.dp)
                        .size(30.dp).background(Color.White, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Rounded.ArrowOutward, contentDescription = null, tint = AccentCobalt, modifier = Modifier.size(16.dp))
                }
            }
            Column(Modifier.padding(horizontal = 13.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(item.title, color = TextPrimary, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text(item.subtitle, color = TextSecondary, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun CarePromoTicket(marketing: MarketingBlockDto) {
    val clipboard = LocalContext.current.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    var copied by remember(marketing.promoCode) { mutableStateOf(false) }
    LaunchedEffect(copied) {
        if (copied) {
            delay(2_000)
            copied = false
        }
    }
    Surface(modifier = Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp), color = InverseSurface) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(marketing.promoBadge, color = AccentLime, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            Text(marketing.promoTerms, color = InverseMuted, style = MaterialTheme.typography.bodyMedium)
            Surface(
                onClick = {
                    clipboard.setPrimaryClip(ClipData.newPlainText("Промокод", marketing.promoCode))
                    copied = true
                },
                color = InverseElevated,
                shape = RoundedCornerShape(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(marketing.promoCode, Modifier.weight(1f), color = InverseInk, fontFamily = FontFamily.Monospace)
                    Text(if (copied) "Скопійовано" else "Копіювати", color = InverseInk, style = MaterialTheme.typography.labelMedium)
                    Icon(if (copied) Icons.Rounded.Check else Icons.Rounded.ContentCopy, null, tint = AccentLime, modifier = Modifier.size(16.dp))
                }
            }
            Text("Введіть код у кошику", color = InverseMuted, style = MaterialTheme.typography.bodySmall)
        }
    }
}
